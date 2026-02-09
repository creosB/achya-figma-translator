/**
 * Duplicate current page with all its nodes
 */
export function duplicatePage(): PageNode {
  const currentPage = figma.currentPage;
  const newPage = figma.createPage();
  newPage.name = `Translated - ${currentPage.name}`;

  // Copy all nodes
  for (const node of currentPage.children) {
    const clone = node.clone();
    newPage.appendChild(clone);
  }

  figma.currentPage = newPage;
  return newPage;
}
