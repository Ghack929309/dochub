import { useCallback } from "react";
import { useSearchParams } from "react-router";
import {
  FILE_TYPES,
  type SortKey,
  SORT_OPTIONS,
} from "~/utils/document-filters";

export interface DocumentFilters {
  category: string;
  sort: SortKey;
  fileTypes: string[];
  dateFrom: string;
  dateTo: string;
}

export interface PreservedDocumentFilterOptions {
  allowedCategories?: readonly string[];
  defaultCategory?: string;
  includeCategory?: boolean;
  includeDateRange?: boolean;
}

export const DEFAULT_DOCUMENT_SORT: SortKey = "date-desc";

const VALID_SORT_KEYS = new Set<SortKey>(
  SORT_OPTIONS.map((option) => option.key),
);
const VALID_FILE_TYPES = new Set(FILE_TYPES);

function isValidDate(value: string | null): value is string {
  if (!value) {
    return false;
  }

  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) {
    return false;
  }

  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const date = new Date(Date.UTC(year, month - 1, day));

  return (
    !Number.isNaN(date.getTime()) &&
    date.getUTCFullYear() === year &&
    date.getUTCMonth() === month - 1 &&
    date.getUTCDate() === day
  );
}

export function getDefaultDocumentFilters(
  options: PreservedDocumentFilterOptions = {},
): DocumentFilters {
  return {
    category: options.defaultCategory ?? "All",
    sort: DEFAULT_DOCUMENT_SORT,
    fileTypes: [],
    dateFrom: "",
    dateTo: "",
  };
}

export function parsePreservedDocumentFilters(
  searchParams: URLSearchParams,
  options: PreservedDocumentFilterOptions = {},
): DocumentFilters {
  const defaults = getDefaultDocumentFilters(options);
  const includeCategory = options.includeCategory ?? true;
  const includeDateRange = options.includeDateRange ?? true;

  const rawCategory = includeCategory ? searchParams.get("category") : null;
  const rawSort = searchParams.get("sort");
  const rawFileTypes = searchParams.getAll("type");
  const rawDateFrom = includeDateRange ? searchParams.get("from") : null;
  const rawDateTo = includeDateRange ? searchParams.get("to") : null;

  const categoryIsAllowed =
    !options.allowedCategories ||
    options.allowedCategories.includes(rawCategory ?? defaults.category);

  return {
    category:
      includeCategory && rawCategory && categoryIsAllowed
        ? rawCategory
        : defaults.category,
    sort:
      rawSort && VALID_SORT_KEYS.has(rawSort as SortKey)
        ? (rawSort as SortKey)
        : defaults.sort,
    fileTypes: Array.from(
      new Set(
        rawFileTypes.filter((fileType) => VALID_FILE_TYPES.has(fileType)),
      ),
    ),
    dateFrom:
      includeDateRange && isValidDate(rawDateFrom)
        ? rawDateFrom
        : defaults.dateFrom,
    dateTo:
      includeDateRange && isValidDate(rawDateTo) ? rawDateTo : defaults.dateTo,
  };
}

export function buildPreservedDocumentSearchParams(
  filters: DocumentFilters,
  options: PreservedDocumentFilterOptions = {},
) {
  const defaults = getDefaultDocumentFilters(options);
  const includeCategory = options.includeCategory ?? true;
  const includeDateRange = options.includeDateRange ?? true;
  const params = new URLSearchParams();

  if (includeCategory && filters.category !== defaults.category) {
    params.set("category", filters.category);
  }
  if (filters.sort !== defaults.sort) {
    params.set("sort", filters.sort);
  }
  filters.fileTypes.forEach((fileType) => params.append("type", fileType));
  if (includeDateRange) {
    if (filters.dateFrom) {
      params.set("from", filters.dateFrom);
    }
    if (filters.dateTo) {
      params.set("to", filters.dateTo);
    }
  }

  return params;
}

export function getDocumentOrderBy(sort: SortKey) {
  switch (sort) {
    case "date-asc":
      return { createdAt: "asc" as const };
    case "title-asc":
      return { title: "asc" as const };
    case "title-desc":
      return { title: "desc" as const };
    case "size-desc":
      return { fileSize: "desc" as const };
    case "size-asc":
      return { fileSize: "asc" as const };
    case "date-desc":
    default:
      return { createdAt: "desc" as const };
  }
}

export function usePreservedDocumentFilters(
  options: PreservedDocumentFilterOptions = {},
) {
  const [searchParams, setSearchParams] = useSearchParams();
  const filters = parsePreservedDocumentFilters(searchParams, options);
  const defaultFilters = getDefaultDocumentFilters(options);

  const updateFilters = useCallback(
    (nextFilters: Partial<DocumentFilters>) => {
      const mergedFilters: DocumentFilters = {
        ...filters,
        ...nextFilters,
      };

      setSearchParams(
        buildPreservedDocumentSearchParams(mergedFilters, options),
        {
          replace: true,
        },
      );
    },
    [filters, options, setSearchParams],
  );

  const clearFilters = useCallback(() => {
    setSearchParams(
      buildPreservedDocumentSearchParams(defaultFilters, options),
      {
        replace: true,
      },
    );
  }, [defaultFilters, options, setSearchParams]);

  return {
    filters,
    defaultFilters,
    updateFilters,
    clearFilters,
  };
}
