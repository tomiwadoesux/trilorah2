import fs from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'
import { DOORS, parseRecipe, unexplainedDoors, worstDoor, type Ability, type RecipeStep } from './schema'

/**
 * The gate every shipped recipe passes before the catalogue takes it
 * (scripts/build-recipe-catalog.mjs applies the same rules): it parses, it
 * says which versions it is for, and every ability that goes below the
 * accessible rung says why nothing higher worked.
 */
const dir = path.join(__dirname, 'shipped')
const files = fs.readdirSync(dir).filter((n) => n.endsWith('.json')).sort()

describe.each(files)('shipped recipe %s', (file) => {
  const raw = JSON.parse(fs.readFileSync(path.join(dir, file), 'utf8'))
  const recipe = parseRecipe(raw)

  it('is a complete recipe with a version range and a revision', () => {
    expect(recipe).not.toBeNull()
    expect(recipe!.app.versions, 'app.versions says which versions it was written for').toBeTruthy()
    expect(recipe!.revision, 'revision counts up with each publish').toBeGreaterThanOrEqual(1)
  })

  it('explains every ability that goes below the accessible rung', () => {
    expect(unexplainedDoors(recipe!)).toEqual([])
  })

  it('does not keep a reason for an ability it does not have, nor a reason for a high door', () => {
    for (const [ability, why] of Object.entries(recipe!.doors ?? {}) as [Ability, string][]) {
      const steps = recipe!.abilities[ability] as RecipeStep[]
      const door = worstDoor(steps)
      expect(door && DOORS.indexOf(door) > DOORS.indexOf('accessible'), `${ability}: "${why}" explains a door that is not low`).toBe(true)
    }
  })
})
