export interface Document {
  id: string;
  title: string;
  category: string;
  categoryColor: string;
  icon: string;
  date: string;
  size: string;
  source: string;
  fileType: string;
  summary?: string;
  tags?: string[];
  entities?: { type: string; icon: string; color: string }[];
  fields?: { label: string; value: string }[];
}

export interface Category {
  id: string;
  name: string;
  icon: string;
  color: string;
  bgColor: string;
  count: number;
}

export interface Notification {
  id: string;
  title: string;
  description: string;
  time: string;
  icon: string;
  iconBg: string;
  iconColor: string;
  unread: boolean;
}

export const categories: Category[] = [
  {
    id: "financial",
    name: "Financial",
    icon: "wallet",
    color: "#FBBF24",
    bgColor: "#FBBF2420",
    count: 24,
  },
  {
    id: "legal",
    name: "Legal",
    icon: "scale",
    color: "#F87171",
    bgColor: "#F8717120",
    count: 18,
  },
  {
    id: "medical",
    name: "Medical",
    icon: "heart-pulse",
    color: "#60A5FA",
    bgColor: "#60A5FA20",
    count: 12,
  },
  {
    id: "technical",
    name: "Technical",
    icon: "cpu",
    color: "#A78BFA",
    bgColor: "#A78BFA20",
    count: 15,
  },
  {
    id: "educational",
    name: "Educational",
    icon: "book-open",
    color: "#34D399",
    bgColor: "#34D39920",
    count: 31,
  },
  {
    id: "personal",
    name: "Personal",
    icon: "user",
    color: "#FB923C",
    bgColor: "#FB923C20",
    count: 9,
  },
  {
    id: "business",
    name: "Business",
    icon: "briefcase",
    color: "#818CF8",
    bgColor: "#818CF820",
    count: 33,
  },
  {
    id: "government",
    name: "Government",
    icon: "building-2",
    color: "#94A3B8",
    bgColor: "#94A3B820",
    count: 5,
  },
  {
    id: "other",
    name: "Other",
    icon: "file-text",
    color: "#6366F1",
    bgColor: "#6366F120",
    count: 5,
  },
];

export const documents: Document[] = [
  {
    id: "1",
    title: "W-2 Form 2024",
    category: "Tax",
    categoryColor: "#FBBF24",
    icon: "file-text",
    date: "Mar 15, 2024",
    size: "245 KB",
    source: "Upload",
    fileType: "PDF",
    summary:
      "W-2 Wage and Tax Statement for tax year 2024. Shows total wages of $85,400 with federal tax withheld of $14,200.",
    tags: ["tax", "w2", "2024", "wages"],
    entities: [
      { type: "Organization", icon: "building-2", color: "#A78BFA" },
      { type: "Date", icon: "calendar", color: "#34D399" },
      { type: "Currency", icon: "dollar-sign", color: "#FBBF24" },
    ],
    fields: [
      { label: "File Name", value: "W2_2024_Employer.pdf" },
      { label: "Size", value: "245 KB" },
      { label: "Upload Date", value: "Mar 15, 2024" },
      { label: "Source", value: "Upload" },
      { label: "Type", value: "PDF" },
    ],
  },
  {
    id: "2",
    title: "Chase Statement - Jan",
    category: "Banking",
    categoryColor: "#34D399",
    icon: "landmark",
    date: "Feb 1, 2024",
    size: "312 KB",
    source: "Gmail Import",
    fileType: "PDF",
    summary:
      "Monthly bank statement for January 2024. Shows ending balance of $12,450.32 with 47 transactions.",
    tags: ["bank", "chase", "statement", "january"],
    entities: [
      { type: "Organization", icon: "building-2", color: "#A78BFA" },
      { type: "Date", icon: "calendar", color: "#34D399" },
      { type: "Currency", icon: "dollar-sign", color: "#FBBF24" },
    ],
    fields: [
      { label: "File Name", value: "Chase_Jan_2024.pdf" },
      { label: "Size", value: "312 KB" },
      { label: "Upload Date", value: "Feb 1, 2024" },
      { label: "Source", value: "Gmail Import" },
      { label: "Type", value: "PDF" },
    ],
  },
  {
    id: "3",
    title: "Lease Agreement",
    category: "Legal",
    categoryColor: "#F87171",
    icon: "scale",
    date: "Jan 10, 2024",
    size: "1.2 MB",
    source: "Upload",
    fileType: "PDF",
    summary:
      "Residential lease agreement for 123 Main St. 12-month term starting February 1, 2024 at $2,100/month.",
    tags: ["lease", "rental", "apartment", "contract"],
    entities: [
      { type: "Organization", icon: "building-2", color: "#A78BFA" },
      { type: "Date", icon: "calendar", color: "#34D399" },
      { type: "Currency", icon: "dollar-sign", color: "#FBBF24" },
    ],
    fields: [
      { label: "File Name", value: "Lease_123Main.pdf" },
      { label: "Size", value: "1.2 MB" },
      { label: "Upload Date", value: "Jan 10, 2024" },
      { label: "Source", value: "Upload" },
      { label: "Type", value: "PDF" },
    ],
  },
  {
    id: "4",
    title: "Insurance Card",
    category: "Medical",
    categoryColor: "#60A5FA",
    icon: "heart-pulse",
    date: "Dec 5, 2023",
    size: "89 KB",
    source: "Camera Scan",
    fileType: "Image",
    summary:
      "Health insurance card from BlueCross BlueShield. Member ID: BCB-284719. Group: EMP-5500.",
    tags: ["insurance", "health", "card", "medical"],
    entities: [
      { type: "Organization", icon: "building-2", color: "#A78BFA" },
      { type: "ID Number", icon: "hash", color: "#6366F1" },
    ],
    fields: [
      { label: "File Name", value: "Insurance_Card.jpg" },
      { label: "Size", value: "89 KB" },
      { label: "Upload Date", value: "Dec 5, 2023" },
      { label: "Source", value: "Camera Scan" },
      { label: "Type", value: "Image" },
    ],
  },
  {
    id: "5",
    title: "Offer Letter - Acme Inc",
    category: "Employment",
    categoryColor: "#A78BFA",
    icon: "briefcase",
    date: "Nov 20, 2023",
    size: "156 KB",
    source: "Gmail Import",
    fileType: "PDF",
    summary:
      "Employment offer letter from Acme Inc. Position: Senior Developer. Annual salary: $125,000 with benefits.",
    tags: ["employment", "offer", "acme", "job"],
    entities: [
      { type: "Organization", icon: "building-2", color: "#A78BFA" },
      { type: "Date", icon: "calendar", color: "#34D399" },
      { type: "Currency", icon: "dollar-sign", color: "#FBBF24" },
    ],
    fields: [
      { label: "File Name", value: "Offer_Acme_Inc.pdf" },
      { label: "Size", value: "156 KB" },
      { label: "Upload Date", value: "Nov 20, 2023" },
      { label: "Source", value: "Gmail Import" },
      { label: "Type", value: "PDF" },
    ],
  },
  {
    id: "6",
    title: "Passport Scan",
    category: "Government",
    categoryColor: "#FB923C",
    icon: "building-2",
    date: "Oct 8, 2023",
    size: "2.1 MB",
    source: "Camera Scan",
    fileType: "Image",
    summary:
      "US Passport scan. Expiration date: June 15, 2029. Passport number: 5XX-XXX-XX3.",
    tags: ["passport", "id", "government", "travel"],
    entities: [
      { type: "Date", icon: "calendar", color: "#34D399" },
      { type: "ID Number", icon: "hash", color: "#6366F1" },
    ],
    fields: [
      { label: "File Name", value: "Passport_Scan.jpg" },
      { label: "Size", value: "2.1 MB" },
      { label: "Upload Date", value: "Oct 8, 2023" },
      { label: "Source", value: "Camera Scan" },
      { label: "Type", value: "Image" },
    ],
  },
];

export const notifications: Notification[] = [
  {
    id: "1",
    title: "Document processed",
    description: "W-2 Form 2024 has been analyzed and categorized",
    time: "2m ago",
    icon: "check-circle",
    iconBg: "#34D39915",
    iconColor: "#34D399",
    unread: true,
  },
  {
    id: "2",
    title: "Sync warning",
    description: "Dropbox connection needs re-authentication",
    time: "15m ago",
    icon: "alert-triangle",
    iconBg: "#FBBF2415",
    iconColor: "#FBBF24",
    unread: true,
  },
  {
    id: "3",
    title: "New documents found",
    description: "3 new attachments imported from Gmail",
    time: "1h ago",
    icon: "mail",
    iconBg: "#6366F115",
    iconColor: "#6366F1",
    unread: false,
  },
  {
    id: "4",
    title: "Category suggestion",
    description: "Lease Agreement may belong in 'Housing' category",
    time: "3h ago",
    icon: "tag",
    iconBg: "#F8717115",
    iconColor: "#F87171",
    unread: false,
  },
  {
    id: "5",
    title: "Backup complete",
    description: "All 142 documents backed up successfully",
    time: "5h ago",
    icon: "shield-check",
    iconBg: "#34D39915",
    iconColor: "#34D399",
    unread: false,
  },
  {
    id: "6",
    title: "AI model updated",
    description: "Document classification accuracy improved to 96%",
    time: "1d ago",
    icon: "sparkles",
    iconBg: "#6366F115",
    iconColor: "#6366F1",
    unread: false,
  },
];

export const connectedSources = [
  { name: "Gmail", status: "connected" as const, color: "#34D399" },
  { name: "iCloud", status: "connected" as const, color: "#34D399" },
  { name: "Dropbox", status: "warning" as const, color: "#FBBF24" },
];

export const recentSearches = [
  "T4 tax slips",
  "Insurance documents",
  "Lease agreement",
  "Mortgage statements",
];

export const searchSuggestions = [
  "Show my tax documents from 2024",
  "Find all bank statements",
  "What's my insurance ID?",
  "Documents expiring soon",
  "Receipts over $500",
  "All scanned documents",
];

export const stats = {
  documents: 142,
  categories: 8,
  sources: 3,
};
