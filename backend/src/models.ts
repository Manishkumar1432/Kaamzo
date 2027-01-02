import mongoose, { Schema, Types } from "mongoose";
import bcrypt from "bcryptjs";
import crypto from "node:crypto";

export const ROLES = ["customer", "provider", "admin"] as const;
export type Role = (typeof ROLES)[number];
export const BOOKING_STATUSES = [
  "Pending",
  "Under Review",
  "Provider Assigned",
  "Accepted",
  "In Progress",
  "Completed",
  "Cancelled",
] as const;
export type BookingStatus = (typeof BOOKING_STATUSES)[number];

const userSchema = new Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 100 },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    phone: { type: String, required: true, trim: true, maxlength: 20 },
    passwordHash: { type: String, required: true, select: false },
    role: { type: String, enum: ["customer", "provider"], required: true },
    isActive: { type: Boolean, default: true },
    passwordChangedAt: { type: Date, default: null },
    resetTokenHash: { type: String, select: false },
    resetTokenExpiresAt: { type: Date, select: false },
  },
  { timestamps: true },
);

const adminAccountSchema = new Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 100 },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    phone: { type: String, required: true, trim: true, maxlength: 20 },
    passwordHash: { type: String, required: true, select: false },
    isActive: { type: Boolean, default: true },
    passwordChangedAt: { type: Date, default: null },
    resetTokenHash: { type: String, select: false },
    resetTokenExpiresAt: { type: Date, select: false },
  },
  { timestamps: true },
);

function addCredentialMethods(schema: Schema): void {
  schema.methods.setPassword = async function (password: string): Promise<void> {
    this.passwordHash = await bcrypt.hash(password, 12);
  };
  schema.methods.verifyPassword = function (password: string): Promise<boolean> {
    return bcrypt.compare(password, this.passwordHash);
  };
  schema.methods.createPasswordReset = function (): string {
    const token = crypto.randomBytes(32).toString("hex");
    this.resetTokenHash = crypto.createHash("sha256").update(token).digest("hex");
    this.resetTokenExpiresAt = new Date(Date.now() + 30 * 60 * 1000);
    return token;
  };
}

addCredentialMethods(userSchema);
addCredentialMethods(adminAccountSchema);

const customerProfileSchema = new Schema(
  {
    userId: { type: Schema.Types.ObjectId, ref: "User", required: true, unique: true },
    address: { type: String, trim: true, maxlength: 300, default: "" },
    city: { type: String, trim: true, maxlength: 100, default: "" },
    pincode: { type: String, trim: true, maxlength: 10, default: "" },
    avatarUrl: { type: String, default: "" },
  },
  { timestamps: true },
);

const providerProfileSchema = new Schema(
  {
    userId: { type: Schema.Types.ObjectId, ref: "User", required: true, unique: true },
    address: { type: String, trim: true, maxlength: 300, required: true },
    pincode: { type: String, trim: true, maxlength: 10, required: true },
    categoryIds: [{ type: Schema.Types.ObjectId, ref: "ServiceCategory" }],
    skills: [{ type: String, trim: true, maxlength: 80 }],
    experienceYears: { type: Number, min: 0, max: 60, default: 0 },
    avatarUrl: { type: String, default: "" },
    bankName: { type: String, trim: true, maxlength: 100, default: "", select: false },
    accountHolderName: { type: String, trim: true, maxlength: 100, default: "", select: false },
    bankAccountNumber: { type: String, trim: true, maxlength: 18, default: "", select: false },
    ifscCode: { type: String, trim: true, maxlength: 11, default: "", select: false },
    paymentMobileNumber: { type: String, trim: true, maxlength: 16, default: "", select: false },
    availability: { type: String, enum: ["available", "unavailable"], default: "available" },
    verificationStatus: { type: String, enum: ["pending", "verified", "rejected"], default: "pending" },
    rejectionReason: { type: String, maxlength: 300, default: "" },
    completedJobs: { type: Number, default: 0 },
  },
  { timestamps: true },
);

const serviceCategorySchema = new Schema(
  {
    name: { type: String, required: true, trim: true, unique: true },
    slug: { type: String, required: true, unique: true },
    icon: { type: String, default: "home" },
    description: { type: String, default: "" },
    isActive: { type: Boolean, default: true },
  },
  { timestamps: true },
);

const bookingSchema = new Schema(
  {
    bookingId: { type: String, required: true, unique: true, index: true },
    customerId: { type: Schema.Types.ObjectId, ref: "User", required: true, index: true },
    categoryId: { type: Schema.Types.ObjectId, ref: "ServiceCategory", required: true },
    description: { type: String, required: true, trim: true, maxlength: 2000 },
    address: { type: String, required: true, trim: true, maxlength: 300 },
    city: { type: String, trim: true, maxlength: 100, default: "" },
    landmark: { type: String, trim: true, maxlength: 100, default: "" },
    pincode: { type: String, required: true, trim: true, maxlength: 10, index: true },
    preferredDate: { type: Date, required: true },
    preferredTime: { type: String, required: true, trim: true, maxlength: 50 },
    imageUrl: { type: String, default: "" },
    status: { type: String, enum: BOOKING_STATUSES, default: "Pending", index: true },
    providerId: { type: Schema.Types.ObjectId, ref: "User", default: null, index: true },
    providerChargedAmount: { type: Number, min: 0, default: null },
    providerChargedAt: { type: Date, default: null },
    contactSharingAuthorized: { type: Boolean, default: false },
    contactSharingAuthorizedBy: { type: Schema.Types.ObjectId, default: null },
    contactSharingAuthorizedAt: { type: Date, default: null },
    cancelledBy: { type: Schema.Types.ObjectId, ref: "User", default: null },
    completedAt: { type: Date, default: null },
    customerSatisfied: { type: Boolean, default: null },
    customerRating: { type: Number, min: 1, max: 5, default: null },
    customerReview: { type: String, trim: true, maxlength: 1000, default: "" },
    feedbackSubmittedAt: { type: Date, default: null },
    reportedPaidAmount: { type: Number, min: 0, default: null },
    reportedPaidAt: { type: Date, default: null },
    reportedPaymentVerifiedAt: { type: Date, default: null },
  },
  { timestamps: true },
);

const providerAssignmentSchema = new Schema(
  {
    bookingId: { type: Schema.Types.ObjectId, ref: "Booking", required: true, index: true },
    providerId: { type: Schema.Types.ObjectId, ref: "User", required: true, index: true },
    assignedBy: { type: Schema.Types.ObjectId, ref: "AdminAccount", required: true },
    assignedAt: { type: Date, default: Date.now },
    status: { type: String, enum: ["assigned", "accepted", "rejected", "completed", "reassigned"], default: "assigned" },
  },
  { timestamps: true },
);
providerAssignmentSchema.index({ bookingId: 1, providerId: 1 }, { unique: true });

const notificationSchema = new Schema(
  {
    userId: { type: Schema.Types.ObjectId, required: true, index: true },
    title: { type: String, required: true, maxlength: 120 },
    body: { type: String, required: true, maxlength: 500 },
    bookingId: { type: Schema.Types.ObjectId, ref: "Booking", default: null },
    readAt: { type: Date, default: null },
  },
  { timestamps: true },
);

const adminActivitySchema = new Schema(
  {
    type: { type: String, enum: ["account", "booking", "payment", "provider", "category", "notification"], required: true },
    title: { type: String, required: true, maxlength: 120 },
    description: { type: String, required: true, maxlength: 500 },
    entityType: { type: String, enum: ["account", "booking", "payment", "provider", "category", "conversation", "message"], default: null },
    entityId: { type: Schema.Types.ObjectId, default: null },
  },
  { timestamps: true },
);
adminActivitySchema.index({ createdAt: -1 });

const conversationSchema = new Schema(
  {
    bookingId: { type: Schema.Types.ObjectId, ref: "Booking", required: true },
    customerId: { type: Schema.Types.ObjectId, ref: "User", required: true },
    providerId: { type: Schema.Types.ObjectId, ref: "User", default: null },
    adminId: { type: Schema.Types.ObjectId, ref: "AdminAccount", required: true },
  },
  { timestamps: true },
);
conversationSchema.index({ bookingId: 1, customerId: 1, providerId: 1 }, { unique: true });

const messageSchema = new Schema(
  {
    conversationId: { type: Schema.Types.ObjectId, ref: "Conversation", required: true, index: true },
    senderId: { type: Schema.Types.ObjectId, required: true },
    body: { type: String, required: true, trim: true, maxlength: 4000 },
  },
  { timestamps: true },
);

const paymentSchema = new Schema(
  {
    bookingId: { type: Schema.Types.ObjectId, ref: "Booking", required: true, unique: true },
    customerId: { type: Schema.Types.ObjectId, ref: "User", required: true },
    amount: { type: Number, required: true, min: 0 },
    currency: { type: String, default: "INR" },
    status: { type: String, enum: ["pending", "paid", "refunded", "failed"], default: "pending" },
    providerReference: { type: String, default: "" },
  },
  { timestamps: true },
);

const providerPayoutSchema = new Schema(
  {
    bookingId: { type: Schema.Types.ObjectId, ref: "Booking", required: true, unique: true },
    providerId: { type: Schema.Types.ObjectId, ref: "User", required: true, index: true },
    amount: { type: Number, required: true, min: 0 },
    currency: { type: String, default: "INR" },
    paidAt: { type: Date, required: true, default: Date.now },
    paidBy: { type: Schema.Types.ObjectId, ref: "AdminAccount", required: true },
  },
  { timestamps: true },
);

export const User = mongoose.models.User || mongoose.model("User", userSchema);
export const AdminAccount = mongoose.models.AdminAccount || mongoose.model("AdminAccount", adminAccountSchema);
export const CustomerProfile = mongoose.models.CustomerProfile || mongoose.model("CustomerProfile", customerProfileSchema);
export const ProviderProfile = mongoose.models.ProviderProfile || mongoose.model("ProviderProfile", providerProfileSchema);
export const ServiceCategory = mongoose.models.ServiceCategory || mongoose.model("ServiceCategory", serviceCategorySchema);
export const Booking = mongoose.models.Booking || mongoose.model("Booking", bookingSchema);
export const ProviderAssignment = mongoose.models.ProviderAssignment || mongoose.model("ProviderAssignment", providerAssignmentSchema);
export const Notification = mongoose.models.Notification || mongoose.model("Notification", notificationSchema);
export const AdminActivity = mongoose.models.AdminActivity || mongoose.model("AdminActivity", adminActivitySchema);
export const Conversation = mongoose.models.Conversation || mongoose.model("Conversation", conversationSchema);
export const Message = mongoose.models.Message || mongoose.model("Message", messageSchema);
export const Payment = mongoose.models.Payment || mongoose.model("Payment", paymentSchema);
export const ProviderPayout = mongoose.models.ProviderPayout || mongoose.model("ProviderPayout", providerPayoutSchema);

export type AuthUser = { id: string; role: Role; issuedAt?: number };
export type Id = Types.ObjectId;
