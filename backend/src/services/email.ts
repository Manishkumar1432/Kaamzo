import nodemailer from "nodemailer";

export async function sendPasswordResetEmail(email: string, token: string): Promise<void> {
  const smtpUrl = process.env.SMTP_URL;
  const from = process.env.MAIL_FROM;
  const resetUrl = process.env.APP_RESET_URL;
  if (!smtpUrl || !from || !resetUrl) throw new Error("Password reset email is not configured");
  const transporter = nodemailer.createTransport(smtpUrl);
  const separator = resetUrl.includes("?") ? "&" : "?";
  await transporter.sendMail({
    from,
    to: email,
    subject: "Reset your Kaamzo password",
    text: `Use this link within 30 minutes to reset your password:\n\n${resetUrl}${separator}token=${encodeURIComponent(token)}\n\nIf you did not request this, ignore this email.`,
  });
}
