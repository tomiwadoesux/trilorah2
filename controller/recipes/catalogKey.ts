/**
 * The public half of the key that signs Trilorah's recipe catalogue
 * (scripts/build-recipe-catalog.mjs signs; controller/recipes/catalog.ts
 * checks). The private half lives with the owner, never in this repository.
 * A new key here means every church must update Trilorah before it trusts a
 * catalogue signed with it.
 */
export const CATALOG_PUBLIC_KEY_PEM = `-----BEGIN PUBLIC KEY-----
MCowBQYDK2VwAyEA4+JRBnqLFsa2hoYek8nMRMHcvAlHNP6k5vaPBvjD1wc=
-----END PUBLIC KEY-----
`

/** Where the catalogue is published. A setting may point elsewhere; empty switches the fetch off. */
export const DEFAULT_CATALOG_URL = 'https://trilorah.com/controller/recipes/catalog.json'
