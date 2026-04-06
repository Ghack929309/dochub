export type SortKey =
  | "date-desc"
  | "date-asc"
  | "title-asc"
  | "title-desc"
  | "size-desc"
  | "size-asc";

export const SORT_OPTIONS: { key: SortKey; label: string; icon: string }[] = [
  { key: "date-desc", label: "Newest First", icon: "arrow-down-wide-narrow" },
  { key: "date-asc", label: "Oldest First", icon: "arrow-up-wide-narrow" },
  { key: "title-asc", label: "Title A–Z", icon: "arrow-up-a-z" },
  { key: "title-desc", label: "Title Z–A", icon: "arrow-down-z-a" },
  { key: "size-desc", label: "Largest First", icon: "hard-drive-download" },
  { key: "size-asc", label: "Smallest First", icon: "hard-drive-upload" },
];

export const FILE_TYPES = ["PDF", "DOCX", "XLSX", "Image", "TXT", "CSV"];

export const IMAGE_EXTENSIONS = ["PNG", "JPG", "JPEG", "HEIC"];

export const CATEGORY_STYLE: Record<
  string,
  { icon: string; color: string; bgColor: string }
> = {
  Financial: { icon: "wallet", color: "#FBBF24", bgColor: "#FBBF241A" },
  Legal: { icon: "scale", color: "#F87171", bgColor: "#F871711A" },
  Medical: { icon: "heart-pulse", color: "#60A5FA", bgColor: "#60A5FA1A" },
  Technical: { icon: "cpu", color: "#A78BFA", bgColor: "#A78BFA1A" },
  Educational: { icon: "book-open", color: "#34D399", bgColor: "#34D3991A" },
  Personal: { icon: "user", color: "#FB923C", bgColor: "#FB923C1A" },
  Business: { icon: "briefcase", color: "#818CF8", bgColor: "#818CF81A" },
  Government: { icon: "building-2", color: "#94A3B8", bgColor: "#94A3B81A" },
  Other: { icon: "file-text", color: "#6366F1", bgColor: "#6366F11A" },
};

export function getCategoryStyle(name: string) {
  return CATEGORY_STYLE[name] ?? CATEGORY_STYLE.Other;
}

export function expandFileTypes(types: string[]): string[] {
  return types.flatMap((t) => (t === "Image" ? IMAGE_EXTENSIONS : [t]));
}

export function matchesFileType(docType: string, filterTypes: string[]): boolean {
  return filterTypes.some((ft) =>
    ft === "Image" ? IMAGE_EXTENSIONS.includes(docType) : ft === docType,
  );
}

export function sortKeyToApiParams(key: SortKey): {
  sort_by: "date" | "title" | "size";
  sort_order: "asc" | "desc";
} {
  const map: Record<
    SortKey,
    { sort_by: "date" | "title" | "size"; sort_order: "asc" | "desc" }
  > = {
    "date-desc": { sort_by: "date", sort_order: "desc" },
    "date-asc": { sort_by: "date", sort_order: "asc" },
    "title-asc": { sort_by: "title", sort_order: "asc" },
    "title-desc": { sort_by: "title", sort_order: "desc" },
    "size-desc": { sort_by: "size", sort_order: "desc" },
    "size-asc": { sort_by: "size", sort_order: "asc" },
  };
  return map[key];
}

export function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function formatDate(date: Date): string {
  return new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  }).format(date);
}

export function sortDocs<
  T extends { createdAt: string; title: string; fileSize: number },
>(docs: T[], sort: SortKey): T[] {
  return [...docs].sort((a, b) => {
    switch (sort) {
      case "date-desc":
        return (
          new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
        );
      case "date-asc":
        return (
          new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime()
        );
      case "title-asc":
        return a.title.localeCompare(b.title);
      case "title-desc":
        return b.title.localeCompare(a.title);
      case "size-desc":
        return b.fileSize - a.fileSize;
      case "size-asc":
        return a.fileSize - b.fileSize;
      default:
        return 0;
    }
  });
}
