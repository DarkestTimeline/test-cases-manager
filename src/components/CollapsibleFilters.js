"use client";

import { useState } from "react";
import Badge from "./Badge";
import { ChevronDownIcon, ChevronRightIcon } from "./icons";

export default function CollapsibleFilters({ children, activeCount }) {
  const [isOpen, setIsOpen] = useState(activeCount > 0);

  return (
    <div className="mb-6">
      <button
        type="button"
        onClick={() => setIsOpen(!isOpen)}
        aria-expanded={isOpen}
        className="flex items-center gap-2 text-sm font-medium text-slate-600 hover:text-primary mb-2"
      >
        {isOpen ? <ChevronDownIcon size={16} /> : <ChevronRightIcon size={16} />}
        More Filters
        {activeCount > 0 && (
          <Badge className="bg-primary-light text-primary">
            {activeCount} active
          </Badge>
        )}
      </button>
      <div className={isOpen ? undefined : "hidden"}>{children}</div>
    </div>
  );
}
