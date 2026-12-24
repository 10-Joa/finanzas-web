import { Category, CategoryKind } from '../../shared/api/models';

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
