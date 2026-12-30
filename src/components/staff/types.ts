export interface MessageItem {
  id: number;
  role: "user" | "assistant" | "system";
  content: string;
  createdAt: string;
}

export interface ConversationItem {
  id: string;
  customerName: string | null;
  status: "active" | "handed_over";
  createdAt: string;
  updatedAt: string;
  messages: MessageItem[];
}

export interface HandoverItem {
  id: number;
  conversationId: string;
  customerName: string | null;
  reason: string;
  summary: string;
  category: string;
  createdAt: string;
}

export interface BookingItem {
  id: number;
  bookingRef: string;
  customerName: string;
  phone: string;
  address: string;
  neighbourhood: string;
  zone: "A" | "B";
  appliance: string;
  brand: string;
  issue: string;
  technician: string | null;
  scheduledDate: string;
  timeWindow: string;
  isWarranty: boolean;
  isSameDay: boolean;
  createdAt: string;
}

export interface RefundItem {
  id: number;
  orderId: string;
  amountCents: number;
  reason: string;
  status: "approved" | "pending_manager";
  createdAt: string;
}

export interface StaffData {
  conversations: ConversationItem[];
  handovers: HandoverItem[];
  bookings: BookingItem[];
  refunds: RefundItem[];
}
