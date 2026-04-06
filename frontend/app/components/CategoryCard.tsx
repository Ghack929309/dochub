import { Link } from "react-router";
import { Icon } from "./Icon";
import type { Category } from "~/data/mock";

export function CategoryCard({ category }: { category: Category }) {
  return (
    <Link
      to={`/categories/${category.name.toLowerCase()}`}
      className="flex items-center gap-2.5 bg-surface rounded-2xl h-14 px-3.5 flex-1"
    >
      <div
        className="flex items-center justify-center w-8 h-8 rounded-lg"
        style={{ backgroundColor: category.bgColor }}
      >
        <Icon name={category.icon} size={16} color={category.color} />
      </div>
      <div className="flex flex-col gap-0.5">
        <span className="text-[13px] font-semibold text-text-primary">
          {category.name}
        </span>
        <span className="text-[11px] text-text-secondary">
          {category.count} docs
        </span>
      </div>
    </Link>
  );
}
