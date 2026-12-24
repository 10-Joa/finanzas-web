import { Category, CategoryKind } from '../api/models';

export interface CategoryNode {
  category: Category;
  children: Category[];
}

export interface CategoryTree {
  roots: CategoryNode[];
  archived: Category[];
}

/** Las de un tipo, con sus subcategorías. Si falta su categoría (se borró o está archivada), van en el primer nivel. */
export function categoryTree(all: readonly Category[], kind: CategoryKind): CategoryTree {
  const own = all
    .filter((category) => category.kind === kind)
    .sort((a, b) => a.name.localeCompare(b.name, 'es'));
  const active = own.filter((category) => !category.archived);
  const isRoot = (category: Category) => !active.some(({ id }) => id === category.parentId);
  return {
    roots: active.filter(isRoot).map((category) => ({
      category,
      children: active.filter(({ parentId }) => parentId === category.id),
    })),
    archived: own.filter((category) => category.archived),
  };
}

/** Dentro de cuáles puede ir. Solo hay un nivel: la que tiene subcategorías no puede ir dentro de otra. */
export function possibleParents(
  all: readonly Category[],
  kind: CategoryKind,
  category?: Category,
): Category[] {
  if (category && all.some(({ parentId }) => parentId === category.id)) {
    return [];
  }
  return categoryTree(all, kind)
    .roots.map((node) => node.category)
    .filter(({ id, parentId }) => id !== category?.id && !parentId);
}
