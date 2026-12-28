import { SchemaPath, SchemaPathTree, validate } from '@angular/forms/signals';
import { firstValueFrom } from 'rxjs';
import { Api } from '../../shared/api/api';
import { createCategory, restoreCategory } from '../../shared/api/functions';
import { Category, CategoryKind } from '../../shared/api/models';
import { categoryTree } from '../../shared/format/category-tree';
import { Value, texts } from '../../shared/i18n/language';

const TEXT = texts({
  es: {
    chooseACategory: 'Elige una categoría.',
    enterTheCategoryName: 'Escribe el nombre de la categoría.',
    useUpTo80Characters: 'Usa hasta 80 caracteres.',
    archived: (name: Value) => `${name} (archivada)`,
  },
  en: {
    chooseACategory: 'Choose a category.',
    enterTheCategoryName: 'Enter a category name.',
    useUpTo80Characters: 'Use up to 80 characters.',
    archived: (name: Value) => `${name} (archived)`,
  },
});

/** En la lista de categorías: crear una. */
export const NEW_CATEGORY = 'NEW';

export interface CategoryChoice {
  id: string;
  label: string;
}

/** Las de un tipo, con su categoría delante. `keep`: la que ya tenía lo que se edita, aunque esté archivada. */
export function categoryChoices(
  all: readonly Category[],
  kind: CategoryKind,
  keep?: string,
): CategoryChoice[] {
  const { roots, archived } = categoryTree(all, kind);
  return [
    ...roots.flatMap(({ category, children }) => [
      { id: category.id, label: category.name },
      ...children.map(({ id, name }) => ({ id, label: `${category.name} · ${name}` })),
    ]),
    ...archived
      .filter(({ id }) => id === keep)
      .map(({ id, name }) => ({ id, label: TEXT.archived(name) })),
  ];
}

/** Crea la categoría. Si ya la tiene se usa esa, y si la había archivado vuelve a estar activa. */
export async function categoryNamed(
  api: Api,
  all: readonly Category[],
  kind: CategoryKind,
  text: string,
): Promise<Category> {
  const name = text.trim();
  const known = all.find(
    (one) => one.kind === kind && !one.parentId && one.name.toLowerCase() === name.toLowerCase(),
  );
  return !known
    ? firstValueFrom(api.invoke(createCategory, { body: { name, kind } }))
    : known.archived
      ? firstValueFrom(api.invoke(restoreCategory, { categoryId: known.id }))
      : known;
}

/** Elegir una o escribir el nombre de la nueva. `asked`: si hace falta. */
export function categoryRules(
  path: SchemaPathTree<{ categoryId: string; categoryName: string }>,
  asked: () => boolean = () => true,
): void {
  validate(path.categoryId as SchemaPath<string>, ({ value }) =>
    asked() && !value() ? { kind: 'required', message: TEXT.chooseACategory } : undefined,
  );
  validate(path.categoryName as SchemaPath<string>, ({ value, valueOf }) =>
    !asked() || valueOf(path.categoryId as SchemaPath<string>) !== NEW_CATEGORY
      ? undefined
      : !value().trim()
        ? { kind: 'required', message: TEXT.enterTheCategoryName }
        : value().trim().length > 80
          ? { kind: 'maxLength', message: TEXT.useUpTo80Characters }
          : undefined,
  );
}
