import { Category, Condition, RequestStatus } from './models';

export const CATEGORIES: { value: Category; label: string; icon: string }[] = [
  { value: 'electronics', label: 'Electronics', icon: 'devices' },
  { value: 'outdoors', label: 'Outdoors', icon: 'forest' },
  { value: 'tools', label: 'Tools', icon: 'construction' },
  { value: 'kitchen', label: 'Kitchen', icon: 'blender' },
  { value: 'clothing', label: 'Clothing', icon: 'checkroom' },
  { value: 'games', label: 'Games', icon: 'casino' },
  { value: 'sports', label: 'Sports', icon: 'sports_soccer' },
  { value: 'books', label: 'Books', icon: 'menu_book' },
  { value: 'other', label: 'Other', icon: 'category' },
];

export const CONDITIONS: { value: Condition; label: string }[] = [
  { value: 'new', label: 'New' },
  { value: 'like_new', label: 'Like new' },
  { value: 'good', label: 'Good' },
  { value: 'fair', label: 'Fair' },
  { value: 'worn', label: 'Worn' },
];

export const STATUS_LABELS: Record<RequestStatus, string> = {
  pending: 'Pending',
  approved: 'Approved',
  declined: 'Declined',
  picked_up: 'On loan',
  returned: 'Returned',
};

export function categoryLabel(value: Category): string {
  return CATEGORIES.find((c) => c.value === value)?.label ?? value;
}

export function categoryIcon(value: Category): string {
  return CATEGORIES.find((c) => c.value === value)?.icon ?? 'category';
}

export function conditionLabel(value: Condition): string {
  return CONDITIONS.find((c) => c.value === value)?.label ?? value;
}
