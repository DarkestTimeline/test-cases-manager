"use client";

import { useState } from "react";
import Badge from "./Badge";
import { ChevronRightIcon } from "./icons";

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
        <ChevronRightIcon
          size={16}
          className={`transition-transform duration-200 ${
            isOpen ? "rotate-90" : ""
          }`}
        />
        More Filters
        {activeCount > 0 && (
          <Badge className="bg-primary-light text-primary">
            {activeCount} active
          </Badge>
        )}
      </button>
      <div className={isOpen ? "expand-in" : "hidden"}>{children}</div>
    </div>
  );
}
