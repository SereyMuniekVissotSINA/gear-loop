export type Category =
  | 'electronics' | 'outdoors' | 'tools' | 'kitchen' | 'clothing' | 'games' | 'sports' | 'books' | 'other';
export type Condition = 'new' | 'like_new' | 'good' | 'fair' | 'worn';
export type RequestStatus = 'pending' | 'approved' | 'declined' | 'picked_up' | 'returned';

export interface UserSummary {
  _id: string;
  name: string;
  residence?: string;
  /** Only shared once a request is approved (picked up, returned). */
  email?: string;
}

export interface User extends UserSummary {
  email: string;
  createdAt: string;
}

export interface AuthResponse {
  token: string;
  user: User;
}

export interface RegisterInput {
  name: string;
  email: string;
  password: string;
  residence?: string;
}

export interface BookedRange {
  startDate: string;
  endDate: string;
  status: RequestStatus;
}

export interface ItemPhoto {
  _id: string;
  url: string;
}

export interface Item {
  _id: string;
  ownerId: UserSummary;
  name: string;
  category: Category;
  condition: Condition;
  description: string;
  photos: ItemPhoto[];
  /** Cover photo (the first one), or null. */
  photoUrl: string | null;
  maxLoanDays: number;
  pickupSpot: string;
  isAvailable: boolean;
  createdAt: string;
  updatedAt: string;
  onLoanUntil: string | null;
  isOverdue: boolean;
  pendingRequests?: number;
  bookedRanges?: BookedRange[];
}

export interface ItemPage {
  items: Item[];
  total: number;
  page: number;
  pages: number;
}

export interface ItemQuery {
  q?: string;
  category?: Category | '';
  availableOn?: string;
  sort?: 'newest' | 'name';
  page?: number;
  limit?: number;
}

export interface ItemInput {
  name: string;
  category: Category;
  condition: Condition;
  description: string;
  maxLoanDays: number;
  pickupSpot: string;
  isAvailable: boolean;
  /** New files to upload (already resized in the browser). */
  newPhotos?: File[];
  /** Existing photos to delete. */
  removePhotoIds?: string[];
  /** Make this existing photo the cover... */
  coverPhotoId?: string;
  /** ...or this one of newPhotos (by index). */
  coverNewIndex?: number;
}

export interface BorrowRequest {
  _id: string;
  itemId: Pick<Item, '_id' | 'name' | 'category' | 'photoUrl' | 'pickupSpot'> | null;
  ownerId: UserSummary;
  borrowerId: UserSummary;
  startDate: string;
  endDate: string;
  message: string;
  status: RequestStatus;
  isOverdue: boolean;
  createdAt: string;
  pickedUpAt?: string;
  returnedAt?: string;
  direction?: 'lending' | 'borrowing';
  /** Chat messages from the other person that I haven't read yet. */
  unreadMessages?: number;
  /** False once a request is declined. */
  chatOpen?: boolean;
}

export interface RequestDetail {
  request: BorrowRequest;
  role: 'owner' | 'borrower';
}

export interface ChatMessage {
  _id: string;
  requestId: string;
  senderId: string;
  body: string;
  createdAt: string;
}

export interface NewRequestInput {
  itemId: string;
  startDate: string;
  endDate: string;
  message?: string;
}

export interface StatusUpdateResult {
  request: BorrowRequest;
  autoDeclined: number;
}

export interface Dashboard {
  counts: { lending: number; borrowing: number; overdue: number; pendingIncoming: number; listings: number };
  incomingRequests: BorrowRequest[];
  activeLoans: BorrowRequest[];
}
