import { Router, Request, Response, NextFunction, RequestHandler } from "express";
import { randomBytes, createHash } from "node:crypto";
import jwt from "jsonwebtoken";
import { v2 as cloudinary } from "cloudinary";
import { z } from "zod";
import {
  AdminActivity,
  AdminAccount,
  Booking,
  BookingStatus,
  BOOKING_STATUSES,
  Conversation,
  CustomerProfile,
  Message,
  Notification,
  Payment,
  ProviderAssignment,
  ProviderPayout,
  ProviderProfile,
  Role,
  ServiceCategory,
  User,
} from "./models";
import { allowRoles, requireAuth, activeAccount } from "./middleware/auth";
import { emitBookingStatusToCustomer } from "./realtime";
import { sendPasswordResetEmail } from "./services/email";

type AsyncHandler = (req: Request, res: Response, next: NextFunction) => Promise<void>;
const asyncRoute = (handler: AsyncHandler): RequestHandler => (req, res, next) => {
  void handler(req, res, next).catch(next);
};
const idSchema = z.string().regex(/^[a-f\d]{24}$/i, "Invalid identifier");
type AdminActivityType = "account" | "booking" | "payment" | "provider" | "category" | "notification";
type AdminActivityEntityType = "account" | "booking" | "payment" | "provider" | "category" | "conversation" | "message";
const userRegistrationSchema = z.object({
  name: z.string().trim().min(2).max(100),
  email: z.string().trim().email().max(254),
  phone: z.string().trim().min(7).max(20),
  password: z.string().min(10).max(128),
  role: z.enum(["customer", "provider"]),
  address: z.string().trim().max(300).optional(),
  city: z.string().trim().max(100).optional(),
  pincode: z.string().trim().min(3).max(10).optional(),
  categoryIds: z.array(idSchema).max(10).optional(),
  skills: z.array(z.string().trim().min(1).max(80)).max(20).optional(),
  experienceYears: z.number().int().min(0).max(60).optional(),
});
const authRouter = Router();
const categoryRouter = Router();
const bookingRouter = Router();
const adminRouter = Router();
const messagesRouter = Router();
const notificationsRouter = Router();
const uploadRouter = Router();
const paymentsRouter = Router();

function tokenFor(id: string, role: Role): string {
  const secret = process.env.JWT_SECRET;
  if (!secret || secret.length < 32) throw new Error("JWT_SECRET must be at least 32 characters");
  return jwt.sign({ role, sub: id }, secret, { expiresIn: (process.env.JWT_EXPIRES_IN || "30d") as jwt.SignOptions["expiresIn"] });
}

async function notify(userId: unknown, title: string, body: string, bookingId?: unknown): Promise<void> {
  await Notification.create({ userId, title, body, bookingId: bookingId || null });
}

async function recordActivity(
  type: AdminActivityType,
  title: string,
  description: string,
  entity?: { type: AdminActivityEntityType; id: unknown },
): Promise<void> {
  await AdminActivity.create({
    type,
    title,
    description,
    ...(entity ? { entityType: entity.type, entityId: entity.id } : {}),
  });
}

function userView(user: any, role?: Role): Record<string, unknown> {
  return { id: user._id, name: user.name, email: user.email, phone: user.phone, role: role || user.role };
}

function searchTermConditions(query: string, fields: string[]): Record<string, unknown>[] {
  return query.split(/\s+/).filter(Boolean).map((term) => {
    const escaped = term.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    return { $or: fields.map((field) => ({ [field]: new RegExp(escaped, "i") })) };
  });
}

async function bookingView(booking: any, viewerRole: Role): Promise<Record<string, unknown>> {
  const category = await ServiceCategory.findById(booking.categoryId).select("name icon");
  const output: Record<string, unknown> = {
    id: booking._id,
    bookingId: booking.bookingId,
    category,
    description: booking.description,
    address: booking.address,
    city: booking.city,
    landmark: booking.landmark,
    pincode: booking.pincode,
    preferredDate: booking.preferredDate,
    preferredTime: booking.preferredTime,
    imageUrl: booking.imageUrl,
    status: booking.status,
    createdAt: booking.createdAt,
    updatedAt: booking.updatedAt,
    completedAt: booking.completedAt || null,
    providerChargedAmount: booking.providerChargedAmount ?? null,
    providerChargedAt: booking.providerChargedAt || null,
  };
  if (viewerRole === "customer" || viewerRole === "admin") {
    output.customerSatisfied = booking.customerSatisfied ?? null;
    output.customerRating = booking.customerRating ?? null;
    output.customerReview = booking.customerReview || "";
    output.feedbackSubmittedAt = booking.feedbackSubmittedAt || null;
    output.reportedPaidAmount = booking.reportedPaidAmount ?? null;
    output.reportedPaidAt = booking.reportedPaidAt || null;
    output.reportedPaymentVerifiedAt = booking.reportedPaymentVerifiedAt || null;
  }
  if (viewerRole === "provider") {
    output.customerRating = booking.customerRating ?? null;
    output.customerReview = booking.customerReview || "";
    output.feedbackSubmittedAt = booking.feedbackSubmittedAt || null;
  }
  if (viewerRole === "admin") {
    const [customer, provider] = await Promise.all([
      User.findById(booking.customerId).select("name email phone"),
      booking.providerId ? User.findById(booking.providerId).select("name email phone") : null,
    ]);
    output.customer = customer ? userView(customer) : null;
    output.provider = provider ? userView(provider) : null;
    output.contactSharingAuthorized = Boolean(booking.contactSharingAuthorized);
    output.contactSharingAuthorizedAt = booking.contactSharingAuthorizedAt || null;
    output.customerId = String(booking.customerId);
    output.providerId = booking.providerId ? String(booking.providerId) : null;
  } else if (viewerRole === "customer" && booking.providerId) {
    const provider = await User.findById(booking.providerId).select("name phone");
    output.provider = provider
      ? { name: provider.name, ...(booking.contactSharingAuthorized ? { phone: provider.phone } : {}) }
      : null;
    output.contactSharingAuthorized = Boolean(booking.contactSharingAuthorized);
  } else if (viewerRole === "provider" && booking.contactSharingAuthorized) {
    const customer = await User.findById(booking.customerId).select("name phone");
    output.customer = customer ? { name: customer.name, phone: customer.phone } : null;
  }
  return output;
}

authRouter.post(
  "/register",
  asyncRoute(async (req, res) => {
    const input = userRegistrationSchema.parse(req.body);
    if (await AdminAccount.exists({ email: input.email.toLowerCase() })) {
      res.status(409).json({ error: "An account already uses this email" });
      return;
    }
    if (input.role === "provider" && (!input.address || !input.pincode || !input.categoryIds?.length)) {
      res.status(400).json({ error: "Providers must supply an address, pincode, and at least one service category" });
      return;
    }
    if (input.role === "provider") {
      const activeCategoryCount = await ServiceCategory.countDocuments({ _id: { $in: input.categoryIds }, isActive: true });
      if (activeCategoryCount !== new Set(input.categoryIds).size) {
        res.status(400).json({ error: "Select valid, active service categories" });
        return;
      }
    }
    const user = new User({
      name: input.name,
      email: input.email,
      phone: input.phone,
      passwordHash: "pending",
      role: input.role,
    });
    await user.setPassword(input.password);
    await user.save();
    if (input.role === "customer") {
      await CustomerProfile.create({ userId: user._id, address: input.address || "", city: input.city || "", pincode: input.pincode || "" });
    } else {
      await ProviderProfile.create({
        userId: user._id,
        address: input.address,
        pincode: input.pincode,
        categoryIds: input.categoryIds,
        skills: input.skills || [],
        experienceYears: input.experienceYears || 0,
      });
    }
    await recordActivity(
      input.role === "provider" ? "provider" : "account",
      input.role === "provider" ? "Provider account registered" : "Customer account registered",
      input.name,
      { type: "account", id: user._id },
    );
    res.status(201).json({ token: tokenFor(String(user._id), input.role), user: userView(user) });
  }),
);

authRouter.post(
  "/login",
  asyncRoute(async (req, res) => {
    const input = z.object({ email: z.string().trim().email(), password: z.string().min(1).max(128) }).parse(req.body);
    const user = await User.findOne({
      email: input.email.toLowerCase(),
      role: { $in: ["customer", "provider"] },
    }).select("+passwordHash");
    if (!user || !(await (user as any).verifyPassword(input.password))) {
      res.status(401).json({ error: "Email or password is incorrect" });
      return;
    }
    if (!user.get("isActive")) {
      res.status(403).json({ error: "This account has been disabled" });
      return;
    }
    res.json({ token: tokenFor(String(user._id), user.get("role") as Role), user: userView(user) });
  }),
);

authRouter.post(
  "/admin/login",
  asyncRoute(async (req, res) => {
    const input = z.object({ email: z.string().trim().email(), password: z.string().min(1).max(128) }).parse(req.body);
    const admin = await AdminAccount.findOne({ email: input.email.toLowerCase() }).select("+passwordHash");
    if (!admin || !(await (admin as any).verifyPassword(input.password))) {
      res.status(401).json({ error: "Email or password is incorrect" });
      return;
    }
    if (!admin.get("isActive")) {
      res.status(403).json({ error: "This account has been disabled" });
      return;
    }
    res.json({ token: tokenFor(String(admin._id), "admin"), user: userView(admin, "admin") });
  }),
);

authRouter.post(
  "/forgot-password",
  asyncRoute(async (req, res) => {
    const { email } = z.object({ email: z.string().trim().email() }).parse(req.body);
    if (!process.env.SMTP_URL || !process.env.MAIL_FROM || !process.env.APP_RESET_URL) {
      res.status(503).json({ error: "Password reset email is not configured" });
      return;
    }
    const normalizedEmail = email.toLowerCase();
    const user = await AdminAccount.findOne({ email: normalizedEmail }) || await User.findOne({ email: normalizedEmail });
    if (user) {
      const token = (user as any).createPasswordReset();
      await user.save();
      try {
        await sendPasswordResetEmail(email.toLowerCase(), token);
      } catch {
        user.set("resetTokenHash", undefined);
        user.set("resetTokenExpiresAt", undefined);
        user.set("passwordChangedAt", new Date());
        await user.save();
        res.status(503).json({ error: "Password reset email could not be sent" });
        return;
      }
    }
    res.json({ message: "If an account exists for this email, password reset instructions will be sent." });
  }),
);

authRouter.post(
  "/reset-password",
  asyncRoute(async (req, res) => {
    const input = z.object({ token: z.string().min(32).max(128), password: z.string().min(10).max(128) }).parse(req.body);
    const tokenHash = createHash("sha256").update(input.token).digest("hex");
    const user = await AdminAccount.findOne({ resetTokenHash: tokenHash, resetTokenExpiresAt: { $gt: new Date() } })
      .select("+resetTokenHash +resetTokenExpiresAt")
      || await User.findOne({ resetTokenHash: tokenHash, resetTokenExpiresAt: { $gt: new Date() } })
        .select("+resetTokenHash +resetTokenExpiresAt");
    if (!user) {
      res.status(400).json({ error: "Reset token is invalid or expired" });
      return;
    }
    await (user as any).setPassword(input.password);
    user.set("resetTokenHash", undefined);
    user.set("resetTokenExpiresAt", undefined);
    await user.save();
    res.json({ message: "Password updated. Please sign in again." });
  }),
);

authRouter.get(
  "/me",
  requireAuth,
  activeAccount,
  asyncRoute(async (req, res) => {
    const user = req.auth!.role === "admin"
      ? await AdminAccount.findById(req.auth!.id).select("-passwordHash")
      : await User.findById(req.auth!.id).select("-passwordHash");
    if (!user) {
      res.status(404).json({ error: "Account not found" });
      return;
    }
    const profile = req.auth!.role === "customer"
      ? await CustomerProfile.findOne({ userId: user._id })
      : req.auth!.role === "provider"
        ? await ProviderProfile.findOne({ userId: user._id })
          .select("+bankName +accountHolderName +bankAccountNumber +ifscCode +paymentMobileNumber")
          .populate("categoryIds", "name icon")
        : null;
    res.json({ user: userView(user, req.auth!.role), profile });
  }),
);

authRouter.patch(
  "/profile",
  requireAuth,
  activeAccount,
  asyncRoute(async (req, res) => {
    const input = z.object({
      name: z.string().trim().min(2).max(100).optional(),
      phone: z.string().trim().min(7).max(20).optional(),
      address: z.string().trim().max(300).optional(),
      city: z.string().trim().max(100).optional(),
      pincode: z.string().trim().max(10).optional(),
      avatarUrl: z.string().url().max(1000).optional(),
      skills: z.array(z.string().trim().min(1).max(80)).max(20).optional(),
      experienceYears: z.number().int().min(0).max(60).optional(),
      availability: z.enum(["available", "unavailable"]).optional(),
      bankName: z.string().trim().refine((value) => !value || value.length >= 2).max(100).optional(),
      accountHolderName: z.string().trim().refine((value) => !value || value.length >= 2).max(100).optional(),
      bankAccountNumber: z.string().trim().regex(/^(?:\d{9,18})?$/, "Enter a valid bank account number").optional(),
      ifscCode: z.string().trim().regex(/^(?:[A-Z]{4}0[A-Z0-9]{6})?$/i, "Enter a valid IFSC code").transform((value) => value.toUpperCase()).optional(),
      paymentMobileNumber: z.string().trim().regex(/^(?:\+?[0-9]{10,15})?$/, "Enter a valid online payment mobile number").optional(),
    }).parse(req.body);
    const payoutFields = ["bankName", "accountHolderName", "bankAccountNumber", "ifscCode", "paymentMobileNumber"] as const;
    if (req.auth!.role !== "provider" && payoutFields.some((field) => Object.prototype.hasOwnProperty.call(input, field))) {
      res.status(403).json({ error: "Only service providers can update payout details" });
      return;
    }
    const { name, phone, ...profileInput } = input;
    const AccountModel = req.auth!.role === "admin" ? AdminAccount : User;
    const user = await AccountModel.findByIdAndUpdate(req.auth!.id, { ...(name ? { name } : {}), ...(phone ? { phone } : {}) }, { new: true });
    const profileModel = req.auth!.role === "provider" ? ProviderProfile : req.auth!.role === "customer" ? CustomerProfile : null;
    const profile = profileModel && Object.keys(profileInput).length
      ? await profileModel.findOneAndUpdate({ userId: req.auth!.id }, profileInput, { new: true })
      : null;
    if (user && (name || phone || profile)) {
      await recordActivity(
        req.auth!.role === "provider" ? "provider" : "account",
        `${req.auth!.role === "provider" ? "Provider" : req.auth!.role === "customer" ? "Customer" : "Admin"} profile updated`,
        String(user.get("name")),
        { type: "account", id: user._id },
      );
    }
    res.json({ user: user ? userView(user, req.auth!.role) : null, profile });
  }),
);

categoryRouter.get(
  "/",
  asyncRoute(async (_req, res) => {
    const defaults = [
      ["Plumbing", "plumbing"], ["Electrical", "electrical"], ["Carpentry", "carpentry"],
      ["Painting", "painting"], ["AC Repair", "ac-repair"], ["Cleaning", "cleaning"],
      ["Appliance Repair", "appliance-repair"], ["Mechanic", "mechanic"], ["Other Services", "other-services"],
    ];
    if ((await ServiceCategory.estimatedDocumentCount()) === 0) {
      await ServiceCategory.insertMany(defaults.map(([name, slug]) => ({ name, slug, icon: slug })));
    }
    res.json(await ServiceCategory.find({ isActive: true }).sort({ name: 1 }));
  }),
);

bookingRouter.use(requireAuth, activeAccount);
bookingRouter.post(
  "/",
  allowRoles("customer"),
  asyncRoute(async (req, res) => {
    const input = z.object({
      categoryId: idSchema,
      description: z.string().trim().min(10).max(2000),
      address: z.string().trim().min(5).max(300),
      city: z.string().trim().min(2).max(100).optional(),
      landmark: z.string().trim().min(2).max(100).optional(),
      pincode: z.string().trim().min(3).max(10),
      preferredDate: z.coerce.date(),
      preferredTime: z.string().trim().min(2).max(50),
      imageUrl: z.string().url().max(1000).refine((value) => new URL(value).hostname === "res.cloudinary.com", "Image must be stored in Cloudinary").optional().or(z.literal("")),
    }).refine((input) => Boolean(input.landmark || input.city), {
      message: "A landmark is required",
      path: ["landmark"],
    }).parse(req.body);
    if (input.preferredDate.getTime() < Date.now() - 24 * 60 * 60 * 1000) {
      res.status(400).json({ error: "Preferred date must be today or later" });
      return;
    }
    if (!(await ServiceCategory.exists({ _id: input.categoryId, isActive: true }))) {
      res.status(400).json({ error: "Select an active service category" });
      return;
    }
    const booking = await Booking.create({
      ...input,
      bookingId: `KZ-${Date.now().toString(36).toUpperCase()}-${randomBytes(3).toString("hex").toUpperCase()}`,
      customerId: req.auth!.id,
    });
    await recordActivity("booking", "Service request created", booking.bookingId, { type: "booking", id: booking._id });
    await notify(req.auth!.id, "Request received", `Your service request ${booking.bookingId} is pending review.`, booking._id);
    const adminIds = await AdminAccount.find({ isActive: true }).distinct("_id");
    await Notification.insertMany(adminIds.map((userId) => ({
      userId, title: "New service request", body: `Request ${booking.bookingId} needs review.`, bookingId: booking._id,
    })));
    res.status(201).json(await bookingView(booking, "customer"));
  }),
);
bookingRouter.get(
  "/",
  asyncRoute(async (req, res) => {
    const query = req.auth!.role === "customer"
      ? { customerId: req.auth!.id }
      : req.auth!.role === "provider"
        ? { providerId: req.auth!.id }
        : {};
    const bookings = await Booking.find(query).sort({ createdAt: -1 }).limit(100);
    res.json(await Promise.all(bookings.map((booking) => bookingView(booking, req.auth!.role))));
  }),
);
bookingRouter.get(
  "/:id",
  asyncRoute(async (req, res) => {
    const id = idSchema.parse(req.params.id);
    const booking = await Booking.findById(id);
    if (!booking) {
      res.status(404).json({ error: "Booking not found" });
      return;
    }
    const owns = String(booking.get("customerId")) === req.auth!.id;
    const assigned = String(booking.get("providerId")) === req.auth!.id;
    if (req.auth!.role !== "admin" && !owns && !assigned) {
      res.status(403).json({ error: "You cannot access this booking" });
      return;
    }
    res.json(await bookingView(booking, req.auth!.role));
  }),
);
bookingRouter.post(
  "/:id/cancel",
  allowRoles("customer"),
  asyncRoute(async (req, res) => {
    const bookingId = idSchema.parse(req.params.id);
    const booking = await Booking.findOneAndUpdate(
      { _id: bookingId, customerId: req.auth!.id, status: { $nin: ["In Progress", "Completed", "Cancelled"] } },
      {
        $set: {
          status: "Cancelled",
          cancelledBy: req.auth!.id,
          contactSharingAuthorized: false,
          contactSharingAuthorizedBy: null,
          contactSharingAuthorizedAt: null,
        },
      },
      { new: true },
    );
    if (!booking) {
      if (!(await Booking.exists({ _id: bookingId, customerId: req.auth!.id }))) {
        res.status(404).json({ error: "Booking not found" });
        return;
      }
      res.status(409).json({ error: "This booking can no longer be cancelled" });
      return;
    }
    await recordActivity("booking", "Service request cancelled", String(booking.get("bookingId")), { type: "booking", id: booking._id });
    await notify(booking.get("customerId"), "Request cancelled", `Request ${booking.get("bookingId")} was cancelled.`, booking._id);
    if (booking.get("providerId")) await notify(booking.get("providerId"), "Job cancelled", `Request ${booking.get("bookingId")} was cancelled.`, booking._id);
    const admins = await AdminAccount.find({ isActive: true }).distinct("_id");
    await Notification.insertMany(admins.map((userId) => ({
      userId, title: "Request cancelled", body: `Request ${booking.get("bookingId")} was cancelled.`, bookingId: booking._id,
    })));
    res.json(await bookingView(booking, "customer"));
  }),
);
bookingRouter.post(
  "/:id/feedback",
  allowRoles("customer"),
  asyncRoute(async (req, res) => {
    const input = z.object({
      satisfied: z.boolean(),
      rating: z.number().int().min(1).max(5),
      review: z.string().trim().max(1000).optional(),
      amountPaid: z.number().positive().max(10_000_000).optional(),
    }).parse(req.body);
    const bookingId = idSchema.parse(req.params.id);
    const booking = await Booking.findOneAndUpdate(
      {
        _id: bookingId,
        customerId: req.auth!.id,
        status: "Completed",
        feedbackSubmittedAt: null,
      },
      {
        $set: {
          customerSatisfied: input.satisfied,
          customerRating: input.rating,
          customerReview: input.review || "",
          feedbackSubmittedAt: new Date(),
          ...(input.amountPaid !== undefined ? {
            reportedPaidAmount: input.amountPaid,
            reportedPaidAt: new Date(),
            reportedPaymentVerifiedAt: null,
          } : {}),
        },
      },
      { new: true },
    );
    if (!booking) {
      const existing = await Booking.findOne({ _id: bookingId, customerId: req.auth!.id });
      if (!existing) {
        res.status(404).json({ error: "Booking not found" });
        return;
      }
      if (existing.get("status") !== "Completed") {
        res.status(409).json({ error: "Feedback is available after the service is completed" });
        return;
      }
      res.status(409).json({ error: "Feedback has already been submitted for this request" });
      return;
    }
    await recordActivity(
      "notification",
      "Customer feedback received",
      `${booking.get("bookingId")} · ${input.rating}/5 stars${input.amountPaid !== undefined ? ` · INR ${input.amountPaid.toFixed(2)} reported paid` : ""}`,
      { type: "booking", id: booking._id },
    );
    const admins = await AdminAccount.find({ isActive: true }).distinct("_id");
    const satisfaction = input.satisfied ? "Satisfied" : "Not satisfied";
    await Notification.insertMany(admins.map((userId) => ({
      userId,
      title: "Customer feedback received",
      body: `Request ${booking.get("bookingId")}: ${satisfaction}, ${input.rating}/5 stars${input.amountPaid !== undefined ? `, INR ${input.amountPaid.toFixed(2)} reported paid` : ""}.`,
      bookingId: booking._id,
    })));
    res.json(await bookingView(booking, "customer"));
  }),
);
bookingRouter.get(
  "/provider/jobs",
  allowRoles("provider"),
  asyncRoute(async (req, res) => {
    const profile = await ProviderProfile.findOne({ userId: req.auth!.id });
    if (!profile) {
      res.status(404).json({ error: "Provider profile not found" });
      return;
    }
    const [jobs, ratingSummary] = await Promise.all([
      Booking.find({ providerId: req.auth!.id }).sort({ updatedAt: -1 }).limit(100),
      Booking.aggregate([
        { $match: { providerId: profile.get("userId"), customerRating: { $gte: 1, $lte: 5 } } },
        { $group: { _id: null, average: { $avg: "$customerRating" }, count: { $sum: 1 } } },
      ]),
    ]);
    res.json({
      verificationStatus: profile.get("verificationStatus"),
      availability: profile.get("availability"),
      rating: { average: ratingSummary[0]?.average ?? null, count: ratingSummary[0]?.count ?? 0 },
      jobs: await Promise.all(jobs.map((booking) => bookingView(booking, "provider"))),
    });
  }),
);
bookingRouter.patch(
  "/provider/jobs/:id/status",
  allowRoles("provider"),
  asyncRoute(async (req, res) => {
    const input = z.object({
      status: z.enum(["Accepted", "In Progress", "Completed"]),
      providerChargedAmount: z.number().positive().max(10_000_000).optional(),
    }).refine((value) => value.status !== "Completed" || value.providerChargedAmount !== undefined, {
      message: "Enter the amount charged before completing the job",
      path: ["providerChargedAmount"],
    }).parse(req.body);
    const previousStatus: Record<typeof input.status, string> = {
      Accepted: "Provider Assigned",
      "In Progress": "Accepted",
      Completed: "In Progress",
    };
    const bookingId = idSchema.parse(req.params.id);
    const booking = await Booking.findOneAndUpdate(
      { _id: bookingId, providerId: req.auth!.id, status: previousStatus[input.status] },
      {
        $set: {
          status: input.status,
          ...(input.status === "Completed" ? {
            completedAt: new Date(),
            providerChargedAmount: input.providerChargedAmount,
            providerChargedAt: new Date(),
          } : {}),
        },
      },
      { new: true },
    );
    if (!booking) {
      if (!(await Booking.exists({ _id: bookingId, providerId: req.auth!.id }))) {
        res.status(404).json({ error: "Assigned job not found" });
        return;
      }
      res.status(409).json({ error: "That job status transition is not allowed" });
      return;
    }
    await recordActivity(
      "booking",
      "Service request status updated",
      `${booking.get("bookingId")} · ${input.status}`,
      { type: "booking", id: booking._id },
    );
    if (input.status === "In Progress" || input.status === "Completed") {
      emitBookingStatusToCustomer(String(booking.get("customerId")), String(booking._id), input.status);
    }
    await ProviderAssignment.updateOne({ bookingId: booking._id, providerId: req.auth!.id }, { status: input.status.toLowerCase() });
    if (input.status === "Completed") await ProviderProfile.updateOne({ userId: req.auth!.id }, { $inc: { completedJobs: 1 } });
    await notify(booking.get("customerId"), "Booking updated", `Request ${booking.get("bookingId")} is now ${input.status}.`, booking._id);
    res.json(await bookingView(booking, "provider"));
  }),
);

adminRouter.use(requireAuth, activeAccount, allowRoles("admin"));
adminRouter.get(
  "/overview",
  asyncRoute(async (_req, res) => {
    const [customers, providers, totalBookings, statuses, revenue] = await Promise.all([
      User.countDocuments({ role: "customer" }),
      User.countDocuments({ role: "provider" }),
      Booking.countDocuments(),
      Booking.aggregate([{ $group: { _id: "$status", count: { $sum: 1 } } }]),
      Payment.aggregate([{ $match: { status: "paid" } }, { $group: { _id: null, total: { $sum: "$amount" } } }]),
    ]);
    const count = (status: string) => statuses.find((item: any) => item._id === status)?.count || 0;
    res.json({
      customers, providers, totalBookings,
      pendingRequests: count("Pending") + count("Under Review"),
      assignedJobs: count("Provider Assigned") + count("Accepted") + count("In Progress"),
      completedJobs: count("Completed"), cancelledJobs: count("Cancelled"),
      revenue: revenue[0]?.total || 0,
    });
  }),
);
adminRouter.get(
  "/search",
  asyncRoute(async (req, res) => {
    const input = z.object({
      q: z.string().trim().min(2).max(80),
      page: z.coerce.number().int().min(1).max(100).default(1),
    }).safeParse(req.query);
    if (!input.success) {
      res.status(400).json({ error: "Enter at least 2 characters to search" });
      return;
    }

    const { q, page } = input.data;
    const pageSize = 20;
    const skip = (page - 1) * pageSize;
    const userTerms = searchTermConditions(q, ["name", "email", "phone"]);
    const customerProfileTerms = searchTermConditions(q, ["address", "city", "pincode"]);
    const categoryTerms = searchTermConditions(q, ["name", "slug", "description"]);
    const providerTerms = searchTermConditions(q, ["pincode", "address", "skills", "verificationStatus", "availability"]);

    const [matchingUsers, matchingProviders, matchingCustomerProfiles, matchingCategories] = await Promise.all([
      User.find({ role: { $in: ["customer", "provider"] }, $and: userTerms }).select("_id").limit(500),
      User.find({ role: "provider", $and: userTerms }).select("_id").limit(500),
      CustomerProfile.find({ $and: customerProfileTerms }).select("userId").limit(500),
      ServiceCategory.find({ $and: categoryTerms }).select("_id").limit(500),
    ]);
    const userIds = [...matchingUsers.map((user) => user._id), ...matchingCustomerProfiles.map((profile) => profile.get("userId"))];
    const providerUserIds = matchingProviders.map((user) => user._id);
    const categoryIds = matchingCategories.map((category) => category._id);
    const bookingSearchTerms = q.split(/\s+/).filter(Boolean).map((term) => {
      const escaped = term.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      return {
        $or: [
          ...["bookingId", "description", "address", "city", "landmark", "pincode", "preferredTime", "status"]
            .map((field) => ({ [field]: new RegExp(escaped, "i") })),
          ...(categoryIds.length ? [{ categoryId: { $in: categoryIds } }] : []),
          ...(userIds.length ? [{ customerId: { $in: userIds } }, { providerId: { $in: userIds } }] : []),
        ],
      };
    });

    const [customers, providers, bookings, services] = await Promise.all([
      User.find({
        role: "customer",
        $or: [
          { $and: userTerms },
          ...(matchingCustomerProfiles.length ? [{ _id: { $in: matchingCustomerProfiles.map((profile) => profile.get("userId")) } }] : []),
        ],
      })
        .sort({ createdAt: -1 }).skip(skip).limit(pageSize + 1).select("name email phone createdAt"),
      ProviderProfile.find({
        $or: [
          { $and: providerTerms },
          ...(providerUserIds.length ? [{ userId: { $in: providerUserIds } }] : []),
          ...(categoryIds.length ? [{ categoryIds: { $in: categoryIds } }] : []),
        ],
      })
        .populate("userId", "name email phone isActive")
        .populate("categoryIds", "name")
        .sort({ createdAt: -1 }).skip(skip).limit(pageSize + 1),
      Booking.find({ $and: bookingSearchTerms })
        .sort({ createdAt: -1 }).skip(skip).limit(pageSize + 1)
        .populate("categoryId", "name icon")
        .populate("customerId", "name email phone")
        .populate("providerId", "name email phone"),
      ServiceCategory.find({ $and: categoryTerms })
        .sort({ name: 1 }).skip(skip).limit(pageSize + 1),
    ]);
    const customerProfiles = await CustomerProfile.find({ userId: { $in: customers.slice(0, pageSize).map((customer) => customer._id) } })
      .select("userId address city pincode");
    const customerProfilesByUser = new Map(customerProfiles.map((profile) => [String(profile.get("userId")), profile]));

    res.json({
      customers: customers.slice(0, pageSize).map((customer) => {
        const profile = customerProfilesByUser.get(String(customer._id));
        return {
          ...userView(customer, "customer"),
          address: profile?.get("address") || "",
          city: profile?.get("city") || "",
          pincode: profile?.get("pincode") || "",
        };
      }),
      providers: providers.slice(0, pageSize),
      bookings: bookings.slice(0, pageSize).map((booking) => {
        const customer = booking.get("customerId");
        const provider = booking.get("providerId");
        return {
          id: booking._id,
          bookingId: booking.get("bookingId"),
          category: booking.get("categoryId"),
          description: booking.get("description"),
          address: booking.get("address"),
          city: booking.get("city"),
          landmark: booking.get("landmark"),
          pincode: booking.get("pincode"),
          preferredDate: booking.get("preferredDate"),
          preferredTime: booking.get("preferredTime"),
          status: booking.get("status"),
          customer: customer ? userView(customer) : null,
          provider: provider ? userView(provider) : null,
        };
      }),
      services: services.slice(0, pageSize),
      hasMore: {
        customers: customers.length > pageSize,
        providers: providers.length > pageSize,
        bookings: bookings.length > pageSize,
        services: services.length > pageSize,
      },
    });
  }),
);
adminRouter.get(
  "/activity",
  asyncRoute(async (req, res) => {
    const input = z.object({
      date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
      timezoneOffset: z.coerce.number().int().min(-840).max(840),
    }).safeParse(req.query);
    if (!input.success) {
      res.status(400).json({ error: "Provide a valid date and timezone offset" });
      return;
    }
    const [year, month, day] = input.data.date.split("-").map(Number);
    const utcDayStart = Date.UTC(year, month - 1, day);
    if (new Date(utcDayStart).toISOString().slice(0, 10) !== input.data.date) {
      res.status(400).json({ error: "Provide a valid calendar date" });
      return;
    }
    const start = new Date(utcDayStart + input.data.timezoneOffset * 60_000);
    const end = new Date(Date.UTC(year, month - 1, day + 1) + input.data.timezoneOffset * 60_000);
    const inRange = { $gte: start, $lt: end };
    const recordedEvents = await AdminActivity.find({ createdAt: inRange })
      .select("type title description createdAt entityType entityId")
      .sort({ createdAt: -1 });
    const olderBookingIds = [...new Set(recordedEvents
      .filter((event) => event.get("type") === "booking" && !event.get("entityId"))
      .map((event) => String(event.get("description")).split(" · ")[0]))];
    const olderBookings = olderBookingIds.length
      ? await Booking.find({ bookingId: { $in: olderBookingIds } }).select("bookingId")
      : [];
    const olderBookingReferences = new Map(olderBookings.map((booking) => [String(booking.get("bookingId")), String(booking._id)]));
    const loggedEvents = recordedEvents.map((event) => ({
      id: event.id,
      timestamp: (event.get("createdAt") as Date).toISOString(),
      type: event.get("type") as AdminActivityType,
      title: String(event.get("title")),
      description: String(event.get("description")),
      entityType: (event.get("entityType") as AdminActivityEntityType | null) || null,
      entityId: event.get("entityId")
        ? String(event.get("entityId"))
        : olderBookingReferences.get(String(event.get("description")).split(" · ")[0]) || null,
    }));
    const [users, bookings, payments, providers, categories, notifications] = await Promise.all([
      User.find({ role: { $in: ["customer", "provider"] }, createdAt: inRange }).select("name role createdAt"),
      Booking.find({ $or: [{ createdAt: inRange }, { updatedAt: inRange }] })
        .populate("categoryId", "name")
        .populate("customerId", "name")
        .populate("providerId", "name"),
      Payment.find({ $or: [{ createdAt: inRange }, { updatedAt: inRange }] })
        .populate("bookingId", "bookingId"),
      ProviderProfile.find({ createdAt: { $lt: start }, updatedAt: inRange }).populate("userId", "name"),
      ServiceCategory.find({ $or: [{ createdAt: inRange }, { updatedAt: inRange }] }).select("name createdAt updatedAt"),
      Notification.find({
        userId: req.auth!.id,
        createdAt: inRange,
        title: { $nin: ["New service request", "Request cancelled", "Customer feedback received"] },
      }).select("title body createdAt"),
    ]);

    const events: Array<{
      id: string;
      timestamp: string;
      type: AdminActivityType;
      title: string;
      description: string;
      entityType: AdminActivityEntityType | null;
      entityId: string | null;
    }> = [];
    const addEvent = (
      id: string,
      timestamp: Date,
      type: AdminActivityType,
      title: string,
      description: string,
      entity?: { type: AdminActivityEntityType; id: unknown },
    ) => {
      events.push({
        id,
        timestamp: timestamp.toISOString(),
        type,
        title,
        description,
        entityType: entity?.type || null,
        entityId: entity?.id ? String(entity.id) : null,
      });
    };
    for (const user of users) {
      const role = user.get("role") as string;
      addEvent(
        `account:${user.id}`,
        user.get("createdAt") as Date,
        "account",
        role === "provider" ? "Provider account created" : "Customer account created",
        String(user.get("name")),
        { type: "account", id: user._id },
      );
    }
    for (const booking of bookings) {
      const createdAt = booking.get("createdAt") as Date;
      const updatedAt = booking.get("updatedAt") as Date;
      const bookingId = String(booking.get("bookingId"));
      const category = booking.get("categoryId") as { name?: string } | null;
      const customer = booking.get("customerId") as { name?: string } | null;
      const provider = booking.get("providerId") as { name?: string } | null;
      if (createdAt >= start && createdAt < end) {
        addEvent(
          `booking:${booking.id}:created`,
          createdAt,
          "booking",
          "Service request created",
          `${bookingId} · ${category?.name || "Home service"} · ${customer?.name || "Customer"}`,
          { type: "booking", id: booking._id },
        );
      }
      if (updatedAt > createdAt && updatedAt >= start && updatedAt < end) {
        addEvent(
          `booking:${booking.id}:updated`,
          updatedAt,
          "booking",
          "Service request updated",
          `${bookingId} · ${booking.get("status")}${provider?.name ? ` · ${provider.name}` : ""}`,
          { type: "booking", id: booking._id },
        );
      }
      const feedbackAt = booking.get("feedbackSubmittedAt") as Date | null;
      if (feedbackAt && feedbackAt >= start && feedbackAt < end) {
        addEvent(
          `booking:${booking.id}:feedback`,
          feedbackAt,
          "notification",
          "Customer feedback received",
          `${bookingId} · ${booking.get("customerRating")}/5 stars`,
          { type: "booking", id: booking._id },
        );
      }
    }
    for (const payment of payments) {
      const createdAt = payment.get("createdAt") as Date;
      const updatedAt = payment.get("updatedAt") as Date;
      const booking = payment.get("bookingId") as { bookingId?: string } | null;
      const bookingId = booking?.bookingId || "Service request";
      const summary = `${bookingId} · INR ${payment.get("amount")} · ${payment.get("status")}`;
      if (createdAt >= start && createdAt < end) {
        addEvent(`payment:${payment.id}:created`, createdAt, "payment", "Payment request created", summary, { type: "payment", id: payment._id });
      }
      if (updatedAt > createdAt && updatedAt >= start && updatedAt < end) {
        addEvent(`payment:${payment.id}:updated`, updatedAt, "payment", "Payment record updated", summary, { type: "payment", id: payment._id });
      }
    }
    for (const provider of providers) {
      const user = provider.get("userId") as { name?: string } | null;
      addEvent(
        `provider:${provider.id}:updated`,
        provider.get("updatedAt") as Date,
        "provider",
        "Provider profile updated",
        `${user?.name || "Provider"} · ${provider.get("verificationStatus")}`,
        { type: "provider", id: provider._id },
      );
    }
    for (const category of categories) {
      const createdAt = category.get("createdAt") as Date;
      const updatedAt = category.get("updatedAt") as Date;
      if (createdAt >= start && createdAt < end) {
        addEvent(`category:${category.id}:created`, createdAt, "category", "Service category created", String(category.get("name")), { type: "category", id: category._id });
      }
      if (updatedAt > createdAt && updatedAt >= start && updatedAt < end) {
        addEvent(`category:${category.id}:updated`, updatedAt, "category", "Service category updated", String(category.get("name")), { type: "category", id: category._id });
      }
    }
    for (const notification of notifications) {
      addEvent(
        `notification:${notification.id}`,
        notification.get("createdAt") as Date,
        "notification",
        String(notification.get("title")),
        String(notification.get("body")),
        notification.get("bookingId") ? { type: "booking", id: notification.get("bookingId") } : undefined,
      );
    }
    const earliestLoggedAt = recordedEvents.length
      ? recordedEvents[recordedEvents.length - 1].get("createdAt") as Date
      : null;
    const legacyEvents = earliestLoggedAt
      ? events.filter((event) => new Date(event.timestamp) < earliestLoggedAt)
      : events;
    const allEvents = [...loggedEvents, ...legacyEvents].sort((left, right) => right.timestamp.localeCompare(left.timestamp));
    res.json({ events: allEvents });
  }),
);
adminRouter.get(
  "/customers",
  asyncRoute(async (req, res) => {
    const page = Math.max(1, Number(req.query.page) || 1);
    const users = await User.find({ role: "customer" }).sort({ createdAt: -1 }).skip((page - 1) * 50).limit(50).select("name email phone role createdAt isActive");
    res.json(users.map((user) => userView(user)));
  }),
);
adminRouter.post(
  "/users",
  asyncRoute(async (req, res) => {
    const input = userRegistrationSchema.parse(req.body);
    const email = input.email.toLowerCase();
    const [existingUser, existingAdmin] = await Promise.all([
      User.exists({ email }),
      AdminAccount.exists({ email }),
    ]);
    if (existingUser || existingAdmin) {
      res.status(409).json({ error: "An account already uses this email" });
      return;
    }
    let providerDetails: {
      address: string;
      pincode: string;
      categoryIds: string[];
      skills: string[];
      experienceYears: number;
    } | undefined;
    if (input.role === "provider") {
      if (!input.address || !input.pincode || !input.categoryIds?.length) {
        res.status(400).json({ error: "Providers must have an address, pincode, and at least one service category" });
        return;
      }
      const categoryIds = [...new Set(input.categoryIds)];
      const activeCategoryCount = await ServiceCategory.countDocuments({ _id: { $in: categoryIds }, isActive: true });
      if (categoryIds.length !== input.categoryIds.length || activeCategoryCount !== categoryIds.length) {
        res.status(400).json({ error: "Select valid, active service categories without duplicates" });
        return;
      }
      providerDetails = {
        address: input.address,
        pincode: input.pincode,
        categoryIds,
        skills: input.skills || [],
        experienceYears: input.experienceYears || 0,
      };
    }
    const user = new User({
      name: input.name,
      email,
      phone: input.phone,
      passwordHash: "pending",
      role: input.role,
    });
    await user.setPassword(input.password);
    await user.save();
    try {
      if (providerDetails) {
        await ProviderProfile.create({ userId: user._id, ...providerDetails });
      } else {
        await CustomerProfile.create({
          userId: user._id,
          address: input.address || "",
          city: input.city || "",
          pincode: input.pincode || "",
        });
      }
    } catch (error) {
      await User.deleteOne({ _id: user._id });
      throw error;
    }
    await recordActivity(
      input.role === "provider" ? "provider" : "account",
      input.role === "provider" ? "Provider account created" : "Customer account created",
      input.name,
      { type: "account", id: user._id },
    );
    res.status(201).json({ user: userView(user) });
  }),
);
adminRouter.get(
  "/providers",
  asyncRoute(async (req, res) => {
    const filter: Record<string, string> = {};
    if (typeof req.query.verificationStatus === "string") filter.verificationStatus = req.query.verificationStatus;
    if (typeof req.query.pincode === "string") filter.pincode = req.query.pincode.trim();
    const profiles = await ProviderProfile.find(filter).populate("userId", "name email phone isActive").populate("categoryIds", "name");
    res.json(profiles);
  }),
);
adminRouter.get(
  "/providers/:id/payouts",
  asyncRoute(async (req, res) => {
    const providerId = idSchema.parse(req.params.id);
    const [providerUser, profile] = await Promise.all([
      User.findOne({ _id: providerId, role: "provider" }).select("name email phone isActive createdAt"),
      ProviderProfile.findOne({ userId: providerId })
        .select("+bankName +accountHolderName +bankAccountNumber +ifscCode +paymentMobileNumber")
        .populate("categoryIds", "name"),
    ]);
    if (!providerUser || !profile) {
      res.status(404).json({ error: "Provider profile not found" });
      return;
    }

    const bookings = await Booking.find({ providerId }).sort({ createdAt: -1 }).limit(200)
      .populate("categoryId", "name")
      .populate("customerId", "name email phone");
    const payouts = await ProviderPayout.find({ providerId, bookingId: { $in: bookings.map((booking) => booking._id) } });
    const payoutsByBooking = new Map(payouts.map((payout) => [String(payout.get("bookingId")), payout]));

    res.json({
      provider: {
        id: String(providerUser._id),
        name: providerUser.get("name"),
        email: providerUser.get("email"),
        phone: providerUser.get("phone"),
        isActive: providerUser.get("isActive"),
        createdAt: providerUser.get("createdAt"),
        address: profile.get("address"),
        pincode: profile.get("pincode"),
        skills: profile.get("skills"),
        experienceYears: profile.get("experienceYears"),
        avatarUrl: profile.get("avatarUrl"),
        bankName: profile.get("bankName"),
        accountHolderName: profile.get("accountHolderName"),
        bankAccountNumber: profile.get("bankAccountNumber"),
        ifscCode: profile.get("ifscCode"),
        paymentMobileNumber: profile.get("paymentMobileNumber"),
        availability: profile.get("availability"),
        verificationStatus: profile.get("verificationStatus"),
        completedJobs: profile.get("completedJobs"),
        categories: profile.get("categoryIds"),
      },
      jobs: bookings.map((booking) => {
        const payout = payoutsByBooking.get(String(booking._id));
        const category = booking.get("categoryId");
        const customer = booking.get("customerId");
        return {
          id: String(booking._id),
          bookingId: booking.get("bookingId"),
          category: category && typeof category === "object" && "name" in category ? category.name : "",
          description: booking.get("description"),
          address: booking.get("address"),
          city: booking.get("city"),
          landmark: booking.get("landmark"),
          pincode: booking.get("pincode"),
          preferredDate: booking.get("preferredDate"),
          preferredTime: booking.get("preferredTime"),
          status: booking.get("status"),
          createdAt: booking.get("createdAt"),
          completedAt: booking.get("completedAt"),
          providerChargedAmount: booking.get("providerChargedAmount"),
          providerChargedAt: booking.get("providerChargedAt"),
          customer: customer && typeof customer === "object" && "name" in customer
            ? { name: customer.name, email: customer.email, phone: customer.phone }
            : null,
          payout: payout ? {
            amount: payout.get("amount"),
            currency: payout.get("currency"),
            paidAt: payout.get("paidAt"),
          } : null,
        };
      }),
    });
  }),
);
adminRouter.post(
  "/providers/:id/payouts/:bookingId",
  asyncRoute(async (req, res) => {
    const providerId = idSchema.parse(req.params.id);
    const bookingId = idSchema.parse(req.params.bookingId);
    const booking = await Booking.findOne({ _id: bookingId, providerId });
    if (!booking) {
      res.status(404).json({ error: "Provider booking not found" });
      return;
    }
    const payoutProfile = await ProviderProfile.findOne({ userId: providerId })
      .select("+bankAccountNumber +ifscCode +paymentMobileNumber");
    if (!payoutProfile) {
      res.status(404).json({ error: "Provider profile not found" });
      return;
    }
    const hasBankDetails = Boolean(payoutProfile.get("bankAccountNumber") && payoutProfile.get("ifscCode"));
    if (!hasBankDetails && !payoutProfile.get("paymentMobileNumber")) {
      res.status(409).json({ error: "Add valid bank or payment mobile details before recording a payout" });
      return;
    }
    if (booking.get("status") !== "Completed") {
      res.status(409).json({ error: "Only completed jobs can be paid" });
      return;
    }
    const amount = Number(booking.get("providerChargedAmount"));
    if (!Number.isFinite(amount) || amount <= 0) {
      res.status(409).json({ error: "This job has no valid provider charge amount" });
      return;
    }
    if (await ProviderPayout.exists({ bookingId })) {
      res.status(409).json({ error: "This job has already been paid" });
      return;
    }

    let payout;
    try {
      payout = await ProviderPayout.create({
        bookingId,
        providerId,
        amount,
        paidBy: req.auth!.id,
      });
    } catch (error) {
      if (error && typeof error === "object" && "code" in error && error.code === 11000) {
        res.status(409).json({ error: "This job has already been paid" });
        return;
      }
      throw error;
    }

    await recordActivity(
      "payment",
      "Provider payout recorded",
      `${booking.get("bookingId")} · INR ${amount.toFixed(2)}`,
      { type: "payment", id: payout._id },
    );
    await notify(providerId, "Job payment sent", `INR ${amount.toFixed(2)} was recorded as paid for ${booking.get("bookingId")}.`, booking._id);
    res.status(201).json(payout);
  }),
);
adminRouter.patch(
  "/providers/:id/verification",
  asyncRoute(async (req, res) => {
    const input = z.object({ status: z.enum(["verified", "rejected"]), reason: z.string().trim().max(300).optional() }).parse(req.body);
    const provider = await ProviderProfile.findOneAndUpdate(
      { userId: idSchema.parse(req.params.id) },
      { verificationStatus: input.status, rejectionReason: input.status === "rejected" ? input.reason || "" : "" },
      { new: true },
    );
    if (!provider) {
      res.status(404).json({ error: "Provider profile not found" });
      return;
    }
    const providerUser = await User.findById(provider.get("userId")).select("name");
    await recordActivity(
      "provider",
      "Provider verification updated",
      `${providerUser?.get("name") || "Provider"} · ${input.status}`,
      { type: "provider", id: provider.get("userId") },
    );
    await notify(provider.get("userId"), "Provider application updated", `Your provider status is ${input.status}.`);
    res.json(provider);
  }),
);
adminRouter.get(
  "/bookings",
  asyncRoute(async (req, res) => {
    const filter: Record<string, unknown> = {};
    if (typeof req.query.status === "string" && BOOKING_STATUSES.includes(req.query.status as BookingStatus)) filter.status = req.query.status;
    if (typeof req.query.pincode === "string") filter.pincode = req.query.pincode.trim();
    if (typeof req.query.categoryId === "string") filter.categoryId = idSchema.parse(req.query.categoryId);
    const bookings = await Booking.find(filter).sort({ createdAt: -1 }).limit(200);
    res.json(await Promise.all(bookings.map((booking) => bookingView(booking, "admin"))));
  }),
);
adminRouter.patch(
  "/bookings/:id/status",
  asyncRoute(async (req, res) => {
    const { status } = z.object({ status: z.enum(BOOKING_STATUSES) }).parse(req.body);
    const booking = await Booking.findById(idSchema.parse(req.params.id));
    if (!booking) {
      res.status(404).json({ error: "Booking not found" });
      return;
    }
    if (status === "Provider Assigned" && !booking.get("providerId")) {
      res.status(409).json({ error: "Assign a provider before marking this booking assigned" });
      return;
    }
    if (["Accepted", "In Progress", "Completed"].includes(status) && !booking.get("providerId")) {
      res.status(409).json({ error: "Assign a provider before moving this booking forward" });
      return;
    }
    const previousStatus = String(booking.get("status"));
    booking.set({
      status,
      ...(status === "Completed" ? { completedAt: new Date() } : {}),
      ...(status === "Cancelled" ? {
        contactSharingAuthorized: false,
        contactSharingAuthorizedBy: null,
        contactSharingAuthorizedAt: null,
      } : {}),
    });
    await booking.save();
    if (previousStatus !== status) {
      await recordActivity(
        "booking",
        "Service request status updated",
        `${booking.get("bookingId")} · ${status}`,
        { type: "booking", id: booking._id },
      );
    }
    await notify(booking.get("customerId"), "Booking updated", `Request ${booking.get("bookingId")} is now ${status}.`, booking._id);
    if (booking.get("providerId")) await notify(booking.get("providerId"), "Job updated", `Request ${booking.get("bookingId")} is now ${status}.`, booking._id);
    res.json(await bookingView(booking, "admin"));
  }),
);
adminRouter.post(
  "/bookings/:id/assign",
  asyncRoute(async (req, res) => {
    const { providerId } = z.object({ providerId: idSchema }).parse(req.body);
    const [booking, providerUser, providerProfile] = await Promise.all([
      Booking.findById(idSchema.parse(req.params.id)),
      User.findOne({ _id: providerId, role: "provider", isActive: true }),
      ProviderProfile.findOne({ userId: providerId }),
    ]);
    if (!booking) {
      res.status(404).json({ error: "Booking not found" });
      return;
    }
    if (!["Pending", "Under Review", "Provider Assigned"].includes(String(booking.get("status")))) {
      res.status(409).json({ error: "This job can no longer be assigned or reassigned" });
      return;
    }
    if (!providerUser || !providerProfile || providerProfile.get("verificationStatus") !== "verified") {
      res.status(400).json({ error: "Only active, verified providers may be assigned" });
      return;
    }
    if (String(providerProfile.get("pincode") || "").trim() !== String(booking.get("pincode") || "").trim()) {
      res.status(400).json({ error: "Provider PIN code must match the booking PIN code" });
      return;
    }
    if (providerProfile.get("availability") !== "available") {
      res.status(409).json({ error: "Provider is currently unavailable" });
      return;
    }
    if (!(await ServiceCategory.exists({ _id: { $in: providerProfile.get("categoryIds") }, isActive: true }))) {
      res.status(400).json({ error: "Provider has no active service categories" });
      return;
    }
    if (!(providerProfile.get("categoryIds") as any[]).some((categoryId) => String(categoryId) === String(booking.get("categoryId")))) {
      res.status(400).json({ error: "Provider is not registered for this service category" });
      return;
    }
    const previousProviderId = booking.get("providerId");
    if (previousProviderId && String(previousProviderId) !== providerId) {
      await ProviderAssignment.updateMany(
        { bookingId: booking._id, providerId: previousProviderId, status: { $in: ["assigned", "accepted"] } },
        { status: "reassigned" },
      );
      await notify(previousProviderId, "Job reassigned", `Request ${booking.get("bookingId")} has been reassigned by the admin.`, booking._id);
    }
    booking.set({
      providerId,
      status: "Provider Assigned",
      ...(String(previousProviderId || "") !== providerId ? {
        contactSharingAuthorized: false,
        contactSharingAuthorizedBy: null,
        contactSharingAuthorizedAt: null,
      } : {}),
    });
    await booking.save();
    await ProviderAssignment.updateOne(
      { bookingId: booking._id, providerId },
      { bookingId: booking._id, providerId, assignedBy: req.auth!.id, status: "assigned" },
      { upsert: true },
    );
    await recordActivity(
      "booking",
      previousProviderId && String(previousProviderId) !== providerId ? "Provider reassigned" : "Provider assigned",
      `${booking.get("bookingId")} · ${providerUser.get("name")}`,
      { type: "booking", id: booking._id },
    );
    await notify(providerId, "New job assigned", `Request ${booking.get("bookingId")} has been assigned to you.`, booking._id);
    await notify(booking.get("customerId"), "Provider assigned", `A provider has been assigned to ${booking.get("bookingId")}.`, booking._id);
    res.status(200).json(await bookingView(booking, "admin"));
  }),
);
adminRouter.patch(
  "/bookings/:id/contact-sharing",
  asyncRoute(async (req, res) => {
    const { authorized } = z.object({ authorized: z.boolean() }).parse(req.body);
    const booking = await Booking.findByIdAndUpdate(
      idSchema.parse(req.params.id),
      {
        contactSharingAuthorized: authorized,
        contactSharingAuthorizedBy: authorized ? req.auth!.id : null,
        contactSharingAuthorizedAt: authorized ? new Date() : null,
      },
      { new: true },
    );
    if (!booking) {
      res.status(404).json({ error: "Booking not found" });
      return;
    }
    await recordActivity(
      "booking",
      authorized ? "Contact sharing enabled" : "Contact sharing disabled",
      String(booking.get("bookingId")),
      { type: "booking", id: booking._id },
    );
    await notify(booking.get("customerId"), "Contact sharing updated", authorized ? "The admin authorized contact sharing for this booking." : "Contact sharing was disabled for this booking.", booking._id);
    if (booking.get("providerId")) await notify(booking.get("providerId"), "Contact sharing updated", authorized ? "The admin authorized contact sharing for this booking." : "Contact sharing was disabled for this booking.", booking._id);
    res.json(await bookingView(booking, "admin"));
  }),
);
adminRouter.post(
  "/categories",
  asyncRoute(async (req, res) => {
    const category = z.object({
      name: z.string().trim().min(2).max(80),
      slug: z.string().trim().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/),
      icon: z.string().trim().max(40).optional(),
      description: z.string().trim().max(300).optional(),
    }).parse(req.body);
    const createdCategory = await ServiceCategory.create(category);
    await recordActivity(
      "category",
      "Service category created",
      String(createdCategory.get("name")),
      { type: "category", id: createdCategory._id },
    );
    res.status(201).json(createdCategory);
  }),
);
adminRouter.get(
  "/categories",
  asyncRoute(async (_req, res) => {
    res.json(await ServiceCategory.find().sort({ name: 1 }));
  }),
);
adminRouter.patch(
  "/categories/:id",
  asyncRoute(async (req, res) => {
    const changes = z.object({
      name: z.string().trim().min(2).max(80).optional(),
      icon: z.string().trim().max(40).optional(),
      description: z.string().trim().max(300).optional(),
      isActive: z.boolean().optional(),
    }).parse(req.body);
    const category = await ServiceCategory.findByIdAndUpdate(idSchema.parse(req.params.id), changes, { new: true, runValidators: true });
    if (!category) {
      res.status(404).json({ error: "Category not found" });
      return;
    }
    await recordActivity(
      "category",
      "Service category updated",
      String(category.get("name")),
      { type: "category", id: category._id },
    );
    res.json(category);
  }),
);
adminRouter.get(
  "/payments",
  asyncRoute(async (_req, res) => {
    res.json(await Payment.find().populate("bookingId", "bookingId status").populate("customerId", "name email").sort({ createdAt: -1 }).limit(200));
  }),
);
adminRouter.post(
  "/bookings/:id/payment",
  asyncRoute(async (req, res) => {
    const { amount } = z.object({ amount: z.number().positive().max(10_000_000) }).parse(req.body);
    const booking = await Booking.findById(idSchema.parse(req.params.id));
    if (!booking) {
      res.status(404).json({ error: "Booking not found" });
      return;
    }
    if (booking.get("status") === "Cancelled") {
      res.status(409).json({ error: "Cancelled bookings cannot be charged" });
      return;
    }
    const payment = await Payment.create({ bookingId: booking._id, customerId: booking.get("customerId"), amount });
    await recordActivity(
      "payment",
      "Payment request created",
      `${booking.get("bookingId")} · INR ${amount.toFixed(2)}`,
      { type: "payment", id: payment._id },
    );
    await notify(booking.get("customerId"), "Payment request created", `A payment request for INR ${amount.toFixed(2)} is ready for booking ${booking.get("bookingId")}.`, booking._id);
    res.status(201).json(payment);
  }),
);
adminRouter.post(
  "/bookings/:id/confirm-reported-payment",
  asyncRoute(async (req, res) => {
    const booking = await Booking.findById(idSchema.parse(req.params.id));
    if (!booking) {
      res.status(404).json({ error: "Booking not found" });
      return;
    }
    const amount = Number(booking.get("reportedPaidAmount"));
    if (!Number.isFinite(amount) || amount <= 0) {
      res.status(409).json({ error: "This booking has no reported payment amount to verify" });
      return;
    }
    if (booking.get("reportedPaymentVerifiedAt")) {
      res.status(409).json({ error: "This reported payment has already been verified" });
      return;
    }

    let payment = await Payment.findOne({ bookingId: booking._id });
    if (payment) {
      const sameAmount = Math.abs(Number(payment.get("amount")) - amount) < 0.005;
      if (!sameAmount) {
        res.status(409).json({ error: "The reported amount differs from the existing payment record. Reconcile it in Payments first." });
        return;
      }
      if (payment.get("status") !== "paid" && payment.get("status") !== "pending") {
        res.status(409).json({ error: "Only a pending payment can be confirmed from this report" });
        return;
      }
      if (payment.get("status") === "pending") {
        payment.set("status", "paid");
        await payment.save();
      }
    } else {
      payment = await Payment.create({
        bookingId: booking._id,
        customerId: booking.get("customerId"),
        amount,
        status: "paid",
      });
    }

    booking.set("reportedPaymentVerifiedAt", new Date());
    await booking.save();
    await recordActivity(
      "payment",
      "Customer-reported payment verified",
      `${booking.get("bookingId")} · INR ${amount.toFixed(2)}`,
      { type: "payment", id: payment._id },
    );
    await notify(booking.get("customerId"), "Payment confirmed", `Your reported payment of INR ${amount.toFixed(2)} for ${booking.get("bookingId")} has been verified.`, booking._id);
    if (booking.get("providerId")) {
      await notify(booking.get("providerId"), "Payment confirmed", `A payment of INR ${amount.toFixed(2)} for ${booking.get("bookingId")} has been confirmed.`, booking._id);
    }
    res.json({ booking: await bookingView(booking, "admin"), payment });
  }),
);
adminRouter.patch(
  "/payments/:id",
  asyncRoute(async (req, res) => {
    const input = z.object({
      status: z.enum(["pending", "paid", "refunded", "failed"]).optional(),
      providerReference: z.string().max(200).optional(),
      amount: z.number().positive().max(10_000_000).optional(),
    }).refine((value) => Object.keys(value).length > 0, "Provide at least one payment field").parse(req.body);
    const payment = await Payment.findByIdAndUpdate(idSchema.parse(req.params.id), input, { new: true });
    if (!payment) {
      res.status(404).json({ error: "Payment not found" });
      return;
    }
    await recordActivity(
      "payment",
      "Payment record updated",
      `INR ${payment.get("amount")} · ${payment.get("status")}`,
      { type: "payment", id: payment._id },
    );
    await notify(payment.get("customerId"), "Payment status updated", `Your payment record is now ${payment.get("status")}.`, payment.get("bookingId"));
    res.json(payment);
  }),
);

messagesRouter.use(requireAuth, activeAccount);
messagesRouter.get(
  "/conversations",
  asyncRoute(async (req, res) => {
    const query = req.auth!.role === "admin"
      ? {}
      : req.auth!.role === "customer"
        ? { customerId: req.auth!.id }
        : {
          providerId: req.auth!.id,
          bookingId: { $in: await Booking.find({ providerId: req.auth!.id }).distinct("_id") },
        };
    res.json(await Conversation.find(query).populate("bookingId", "bookingId status").sort({ updatedAt: -1 }));
  }),
);
messagesRouter.post(
  "/conversations",
  allowRoles("admin"),
  asyncRoute(async (req, res) => {
    const input = z.object({ bookingId: idSchema, participantId: idSchema, participantRole: z.enum(["customer", "provider"]) }).parse(req.body);
    const booking = await Booking.findById(input.bookingId);
    if (!booking) {
      res.status(404).json({ error: "Booking not found" });
      return;
    }
    const isCustomer = input.participantRole === "customer" && String(booking.get("customerId")) === input.participantId;
    const isProvider = input.participantRole === "provider" && String(booking.get("providerId")) === input.participantId;
    if (!isCustomer && !isProvider) {
      res.status(400).json({ error: "Participant must be the booking's customer or assigned provider" });
      return;
    }
    const conversation = await Conversation.findOneAndUpdate(
      { bookingId: booking._id, customerId: booking.get("customerId"), providerId: isProvider ? input.participantId : null },
      { bookingId: booking._id, customerId: booking.get("customerId"), providerId: isProvider ? input.participantId : null, adminId: req.auth!.id },
      { upsert: true, new: true, setDefaultsOnInsert: true },
    );
    await recordActivity(
      "notification",
      "Conversation opened",
      String(booking.get("bookingId")),
      { type: "conversation", id: conversation._id },
    );
    res.status(201).json(conversation);
  }),
);
messagesRouter.get(
  "/conversations/:id",
  asyncRoute(async (req, res) => {
    const conversation = await Conversation.findById(idSchema.parse(req.params.id));
    if (!conversation) {
      res.status(404).json({ error: "Conversation not found" });
      return;
    }
    const isParticipant = req.auth!.role === "admin" ||
      (req.auth!.role === "customer" && String(conversation.get("customerId")) === req.auth!.id) ||
      (req.auth!.role === "provider" && String(conversation.get("providerId")) === req.auth!.id);
    if (!isParticipant) {
      res.status(403).json({ error: "You cannot access this conversation" });
      return;
    }
    if (req.auth!.role === "provider" && !(await Booking.exists({ _id: conversation.get("bookingId"), providerId: req.auth!.id }))) {
      res.status(403).json({ error: "This job is no longer assigned to you" });
      return;
    }
    res.json(await Message.find({ conversationId: conversation._id }).sort({ createdAt: 1 }).limit(300));
  }),
);
messagesRouter.post(
  "/conversations/:id",
  asyncRoute(async (req, res) => {
    const { body } = z.object({ body: z.string().trim().min(1).max(4000) }).parse(req.body);
    const conversation = await Conversation.findById(idSchema.parse(req.params.id));
    if (!conversation) {
      res.status(404).json({ error: "Conversation not found" });
      return;
    }
    const allowed = req.auth!.role === "admin" ||
      (req.auth!.role === "customer" && String(conversation.get("customerId")) === req.auth!.id) ||
      (req.auth!.role === "provider" && String(conversation.get("providerId")) === req.auth!.id);
    if (!allowed) {
      res.status(403).json({ error: "You cannot send messages in this conversation" });
      return;
    }
    if (req.auth!.role === "provider" && !(await Booking.exists({ _id: conversation.get("bookingId"), providerId: req.auth!.id }))) {
      res.status(403).json({ error: "This job is no longer assigned to you" });
      return;
    }
    const message = await Message.create({ conversationId: conversation._id, senderId: req.auth!.id, body });
    const booking = await Booking.findById(conversation.get("bookingId")).select("bookingId");
    await recordActivity(
      "notification",
      "Message sent",
      `${booking?.get("bookingId") || "Service request"} · ${req.auth!.role}`,
      { type: "message", id: message._id },
    );
    const recipient = req.auth!.role === "admin"
      ? (conversation.get("providerId") || conversation.get("customerId"))
      : conversation.get("adminId");
    await notify(recipient, "New message", "You have a new message about a service request.", conversation.get("bookingId"));
    conversation.set("updatedAt", new Date());
    await conversation.save();
    res.status(201).json(message);
  }),
);

notificationsRouter.use(requireAuth, activeAccount);
notificationsRouter.get(
  "/",
  asyncRoute(async (req, res) => {
    res.json(await Notification.find({ userId: req.auth!.id }).sort({ createdAt: -1 }).limit(100));
  }),
);
notificationsRouter.patch(
  "/:id/read",
  asyncRoute(async (req, res) => {
    const notification = await Notification.findOneAndUpdate(
      { _id: idSchema.parse(req.params.id), userId: req.auth!.id },
      { readAt: new Date() },
      { new: true },
    );
    if (!notification) {
      res.status(404).json({ error: "Notification not found" });
      return;
    }
    res.json(notification);
  }),
);

paymentsRouter.use(requireAuth, activeAccount);
paymentsRouter.get(
  "/provider/summary",
  allowRoles("provider"),
  asyncRoute(async (req, res) => {
    const bookingIds = await Booking.distinct("_id", { providerId: req.auth!.id });
    const payments = bookingIds.length
      ? await Payment.find({ bookingId: { $in: bookingIds } }).select("amount currency status")
      : [];
    type CurrencyTotals = { currency: string; paidAmount: number; pendingAmount: number; paidCount: number; pendingCount: number };
    const totals = new Map<string, CurrencyTotals>();
    for (const payment of payments) {
      const status = payment.get("status");
      if (status !== "paid" && status !== "pending") continue;
      const currency = String(payment.get("currency") || "INR");
      const amount = Number(payment.get("amount"));
      if (!Number.isFinite(amount) || amount < 0) throw new Error("Stored payment amount is invalid");
      const current = totals.get(currency) || { currency, paidAmount: 0, pendingAmount: 0, paidCount: 0, pendingCount: 0 };
      if (status === "paid") {
        current.paidAmount += amount;
        current.paidCount += 1;
      } else {
        current.pendingAmount += amount;
        current.pendingCount += 1;
      }
      totals.set(currency, current);
    }
    res.json({ totals: [...totals.values()] });
  }),
);
paymentsRouter.get(
  "/",
  allowRoles("customer"),
  asyncRoute(async (req, res) => {
    res.json(await Payment.find({ customerId: req.auth!.id }).populate("bookingId", "bookingId status").sort({ createdAt: -1 }));
  }),
);

uploadRouter.post(
  "/signature",
  requireAuth,
  activeAccount,
  asyncRoute(async (req, res) => {
    const cloudName = process.env.CLOUDINARY_CLOUD_NAME;
    const apiKey = process.env.CLOUDINARY_API_KEY;
    const apiSecret = process.env.CLOUDINARY_API_SECRET;
    if (!cloudName || !apiKey || !apiSecret) {
      res.status(503).json({ error: "Image uploads are not configured" });
      return;
    }
    const uploadPreset = process.env.CLOUDINARY_UPLOAD_PRESET;
    if (!uploadPreset) {
      res.status(503).json({ error: "A restricted Cloudinary upload preset is not configured" });
      return;
    }
    cloudinary.config({ cloud_name: cloudName, api_key: apiKey, api_secret: apiSecret });
    const timestamp = Math.floor(Date.now() / 1000);
    const folder = "kaamzo";
    const signature = cloudinary.utils.api_sign_request({ timestamp, folder, upload_preset: uploadPreset }, apiSecret);
    res.json({ cloudName, apiKey, timestamp, folder, uploadPreset, signature });
  }),
);

export const routers = {
  auth: authRouter,
  categories: categoryRouter,
  bookings: bookingRouter,
  admin: adminRouter,
  messages: messagesRouter,
  notifications: notificationsRouter,
  payments: paymentsRouter,
  uploads: uploadRouter,
};
