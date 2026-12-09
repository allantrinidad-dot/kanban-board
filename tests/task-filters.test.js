import { strict as assert } from 'node:assert'
import { test } from 'node:test'
import { defaultFilters, filterTasks, hasTaskFilters } from '../src/cards/taskFilters.js'

const now = new Date(2026, 11, 9, 16)
const cards = [
  { id:'1', title:'Résumé review', description:'Initial planning', assignee_id:'a', due_date:'2026-12-08' },
  { id:'2', title:'Draft outline', description:'Gather résumé feedback', assignee_id:'b', due_date:'2026-12-09' },
  { id:'3', title:'Portfolio', description:'', assignee_id:'a', due_date:'2026-12-16' },
  { id:'4', title:'Follow-up', description:'', assignee_id:null, due_date:null },
  { id:'5', title:'Launch', description:'', assignee_id:'a', due_date:'2026-12-17' },
]
const results = overrides => filterTasks(cards, { ...defaultFilters, ...overrides }, now).map(card => card.id)

test('task search is case- and accent-insensitive in titles and descriptions', () => {
  assert.deepEqual(results({ query:'  RESUME ' }), ['1','2'])
  assert.deepEqual(results({ query:'résumé', assignee:'a' }), ['1'])
  assert.deepEqual(results({ query:'missing' }), [])
})

test('assignee filters handle a specific member and unassigned cards', () => {
  assert.deepEqual(results({ assignee:'a' }), ['1','3','5'])
  assert.deepEqual(results({ assignee:'unassigned' }), ['4'])
})

test('due filters respect local calendar dates and the inclusive seven-day boundary', () => {
  assert.deepEqual(results({ due:'overdue' }), ['1'])
  assert.deepEqual(results({ due:'today' }), ['2'])
  assert.deepEqual(results({ due:'week' }), ['2','3'])
  assert.deepEqual(results({ due:'none' }), ['4'])
  assert.deepEqual(results({ assignee:'a', due:'none' }), [])
})

test('clearing filters leaves the original order and list intact', () => {
  assert.equal(hasTaskFilters({ ...defaultFilters, query:'   ' }), false)
  assert.equal(filterTasks(cards, defaultFilters, now), cards)
})
