import type { ReactNode } from 'react';
import { Search } from 'lucide-react';
import { Input } from '../ui/Input';

export function TableToolbar({
  search, onSearchChange, placeholder = 'Search…', right,
}: { search: string; onSearchChange: (v: string) => void; placeholder?: string; right?: ReactNode }) {
  return (
    <div className="flex flex-wrap items-center gap-2 w-full">
      <div className="w-full sm:w-64">
        <Input
          value={search}
          onChange={(e) => onSearchChange(e.target.value)}
          placeholder={placeholder}
          leftIcon={<Search className="w-4 h-4" />}
        />
      </div>
      {right && <div className="flex flex-wrap items-center gap-2 sm:ml-auto [&>div]:flex-wrap">{right}</div>}
    </div>
  );
}
