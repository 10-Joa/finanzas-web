import { Category } from '../../shared/api/models';
import { categoryTree } from './category-tree';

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
