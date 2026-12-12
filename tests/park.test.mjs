import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createItem, example, footprint, issue, onGrid } from '../src/park.ts'

test('sample models have unique IDs, valid positions and separate data sources', () => {
  const { items } = example()
  assert.equal(new Set(items.map((it) => it.id)).size, items.length)
  for (const it of items) assert.equal(issue(it, items), undefined, it.name)
  const bound = items.filter((it) => it.binding)
  assert.equal(bound.length, 4)
  assert.equal(new Set(bound.map((it) => it.binding)).size, bound.length)
})

test('placement snaps to cell centres and permits stacking but prevents intersections', () => {
  const block = onGrid(createItem('block'), 0.33, 1.2)
  const glass = onGrid(createItem('glass'), 0.9, 0.4)
  assert.deepEqual([block.x, block.z], [1, 1])
  assert.ok(issue(glass, [block]))
  assert.ok(issue({ ...glass, y: 1 }, [block]))
  assert.equal(issue({ ...glass, y: 2 }, [block]), undefined)
  assert.equal(issue({ ...glass, x: 3 }, [block]), undefined)
  assert.ok(issue({ ...glass, y: 62 }, []))
  assert.ok(issue({ ...glass, x: 66 }, []))
})

test('road tiles join on an 8 metre grid. Cars and buildings can sit on top of a surface', () => {
  const road = onGrid(createItem('road'), -6, 14)
  assert.deepEqual([road.x, road.z], [-8, 16])
  assert.equal(issue(createItem('crossing', 0, 16), [road]), undefined)
  assert.ok(issue(createItem('bend', -8, 16), [road]))
  assert.equal(issue(createItem('car', -8, 16), [road]), undefined)
  assert.equal(issue(createItem('tower', -8, 16), [road]), undefined)
})

test('rotating swaps footprint and moving ignores the original instance', () => {
  const a = createItem('factory', 0, 0)
  assert.deepEqual(footprint({ ...a, turn: 1 }), { w: 18, d: 26 })
  assert.equal(issue({ ...a, x: 2 }, [a]), undefined)
  assert.ok(issue({ ...a, turn: 1 }, [a, createItem('tree', 0, 12)]))
})
