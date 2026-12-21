export type Category = { _id: string; name: string; icon: string };
export type Booking = {
  id: string;
  bookingId: string;
  category: { name: string } | null;
  description: string;
  address: string;
  city: string;
  landmark?: string;
  pincode: string;
  preferredDate: string;
  preferredTime: string;
  imageUrl: string;
  status: string;
  customerRating?: number | null;
  customerReview?: string | null;
  feedbackSubmittedAt?: string | null;
  customerSatisfied?: boolean | null;
  provider?: { name: string; email?: string; phone?: string } | null;
  customer?: { name: string; email?: string; phone?: string } | null;
};
export type Conversation = { _id: string; bookingId: { bookingId: string } };
export type Message = { _id: string; senderId: string; body: string; createdAt: string };
export type UserNotification = { _id: string; title: string; body: string; readAt: string | null; createdAt: string };
export type ProviderPaymentSummary = {
  totals: Array<{ currency: string; paidAmount: number; pendingAmount: number; paidCount: number; pendingCount: number }>;
};
export type RequestForm = { categoryId: string; description: string; address: string; landmark: string; pincode: string; preferredDate: string; preferredTime: string };
export type CustomerTabs = { NewRequest: { categoryId?: string } | undefined };
