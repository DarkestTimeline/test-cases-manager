"use server";

// Modules and suites share one implementation (lib/collections.js); this file
// only says which one it is. Server actions have to be exported from a file
// like this one, which is why each function is a one-line wrapper.

import {
  MODULES,
  addCases,
  archiveItem,
  cloneItem,
  createItem,
  createNamedItem,
  removeCases,
  reorderCases,
  updateItem,
} from "@/lib/collections";

export async function createModule(prevState, formData) {
  return createItem(MODULES, prevState, formData);
}

export async function createModuleInline(projectCode, name) {
  return createNamedItem(MODULES, projectCode, name);
}

export async function updateModule(prevState, formData) {
  return updateItem(MODULES, prevState, formData);
}

export async function archiveModule(formData) {
  return archiveItem(MODULES, formData, true);
}

export async function restoreModule(formData) {
  return archiveItem(MODULES, formData, false);
}

export async function cloneModule(formData) {
  return cloneItem(MODULES, formData);
}

export async function addTestCasesToModule(formData) {
  return addCases(MODULES, formData);
}

export async function removeTestCasesFromModule(formData) {
  return removeCases(MODULES, formData);
}

export async function reorderModuleCases(parentId, orderedIds) {
  return reorderCases(MODULES, parentId, orderedIds);
}
