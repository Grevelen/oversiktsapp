import type { Person, PersonFilter } from "../domain/types";
import { DraggablePeopleChips } from "./DraggablePeopleChips";

export function PersonFilterBar({
  people,
  value,
  onChange,
  onReorderPeople,
}: {
  people: Person[];
  value: PersonFilter;
  onChange: (next: PersonFilter) => void;
  onReorderPeople?: (nextPeople: Person[]) => void;
}) {
  if (people.length === 0) return null;

  return (
    <DraggablePeopleChips
      people={people}
      value={value}
      onChange={onChange}
      onReorderPeople={onReorderPeople}
      variant="bar"
    />
  );
}
