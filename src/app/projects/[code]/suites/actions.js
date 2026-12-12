"use server";

// Modules and suites share one implementation (lib/collections.js); this file
// only says which one it is. Server actions have to be exported from a file
// like this one, which is why each function is a one-line wrapper.

import {
  SUITES,
  addCases,
  archiveItem,
  cloneItem,
  createItem,
  removeCases,
  reorderCases,
  updateItem,
} from "@/lib/collections";

export async function createSuite(prevState, formData) {
  return createItem(SUITES, prevState, formData);
}

export async function updateSuite(prevState, formData) {
  return updateItem(SUITES, prevState, formData);
}

export async function archiveSuite(formData) {
  return archiveItem(SUITES, formData, true);
}

export async function restoreSuite(formData) {
  return archiveItem(SUITES, formData, false);
}

export async function cloneSuite(formData) {
  return cloneItem(SUITES, formData);
}

export async function addTestCasesToSuite(formData) {
  return addCases(SUITES, formData);
}

export async function removeTestCasesFromSuite(formData) {
  return removeCases(SUITES, formData);
}

export async function reorderSuiteCases(parentId, orderedIds) {
  return reorderCases(SUITES, parentId, orderedIds);
}
