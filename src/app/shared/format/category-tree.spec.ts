import { Category } from '../api/models';
import { categoryTree, possibleParents } from './category-tree';

const category = (id: string, more: Partial<Category> = {}): Category => ({
  id,
  name: id,
  kind: 'EXPENSE',
  archived: false,
  ...more,
});

it('ordena, agrupa y no pierde ninguna', () => {
  const tree = categoryTree(
    [
      category('Transporte'),
      category('Comida'),
      category('Delivery', { parentId: 'Comida' }),
      category('Archivada', { archived: true }),
      category('Hija de archivada', { parentId: 'Archivada' }),
      category('Huérfana', { parentId: 'ya no existe' }),
      category('Sueldo', { kind: 'INCOME' }),
    ],
    'EXPENSE',
  );
  expect(tree.roots.map((node) => [node.category.id, node.children.map(({ id }) => id)])).toEqual([
    ['Comida', ['Delivery']],
    ['Hija de archivada', []],
    ['Huérfana', []],
    ['Transporte', []],
  ]);
  expect(tree.archived.map(({ id }) => id)).toEqual(['Archivada']);
});

it('solo se puede ir dentro de una principal activa, y no con subcategorías propias', () => {
  const all = [
    category('Comida'),
    category('Delivery', { parentId: 'Comida' }),
    category('Transporte'),
    category('Archivada', { archived: true }),
    // Se ve en el primer nivel, pero sigue siendo una subcategoría
    category('Hija de archivada', { parentId: 'Archivada' }),
    category('Sueldo', { kind: 'INCOME' }),
  ];
  const options = (one?: Category) => possibleParents(all, 'EXPENSE', one).map(({ id }) => id);
  expect(options()).toEqual(['Comida', 'Transporte']);
  expect(options(all[2])).toEqual(['Comida']);
  expect(options(all[1])).toEqual(['Comida', 'Transporte']);
  expect(options(all[0])).toEqual([]);
});
