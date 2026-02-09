// Frame Analyzer
// Analyzes frames for translation planning and positioning

import { FrameAnalysis } from '../types/translation';

/**
 * Analyze a frame to determine its structure and translation complexity
 */
export function analyzeFrame(frame: FrameNode): FrameAnalysis {
  let textNodeCount = 0;
  let childFrames: string[] = [];

  function traverse(node: SceneNode): void {
    if (node.type === 'TEXT') {
      textNodeCount++;
    } else if (node.type === 'FRAME') {
      childFrames.push(node.id);
    }

    if ('children' in node) {
      for (const child of node.children) {
        traverse(child as SceneNode);
      }
    }
  }

  for (const child of frame.children) {
    traverse(child as SceneNode);
  }

  // Determine complexity
  let complexity: 'low' | 'medium' | 'high';
  if (textNodeCount <= 5 && childFrames.length === 0) {
    complexity = 'low';
  } else if (textNodeCount <= 20 && childFrames.length <= 3) {
    complexity = 'medium';
  } else {
    complexity = 'high';
  }

  // Check for auto-layout
  const hasAutoLayout = frame.layoutMode !== 'NONE';
  const layoutDirection: 'HORIZONTAL' | 'VERTICAL' | undefined =
    hasAutoLayout && (frame.layoutMode === 'HORIZONTAL' || frame.layoutMode === 'VERTICAL')
      ? frame.layoutMode
      : undefined;

  return {
    frameId: frame.id,
    frameName: frame.name,
    textNodeCount,
    hasAutoLayout,
    layoutDirection,
    childFrames,
    complexity,
  };
}

/**
 * Analyze multiple frames for batch translation
 */
export function analyzeFrames(frameIds: string[]): FrameAnalysis[] {
  const analyses: FrameAnalysis[] = [];

  for (const frameId of frameIds) {
    const frame = figma.getNodeById(frameId);
    if (frame && frame.type === 'FRAME') {
      analyses.push(analyzeFrame(frame as FrameNode));
    }
  }

  return analyses;
}

/**
 * Get total text node count across multiple frames
 */
export function getTotalTextNodeCount(analyses: FrameAnalysis[]): number {
  return analyses.reduce((sum, analysis) => sum + analysis.textNodeCount, 0);
}

/**
 * Check if frames can be placed side-by-side
 */
export function canPlaceSideBySide(analyses: FrameAnalysis[]): boolean {
  // If any frame has high complexity or many children, side-by-side might be problematic
  return analyses.every(a => a.complexity !== 'high' && a.childFrames.length <= 5);
}

/**
 * Calculate bounding box for multiple frames
 */
export function calculateBoundingBox(frames: FrameNode[]): {
  x: number;
  y: number;
  width: number;
  height: number;
} {
  if (frames.length === 0) {
    return { x: 0, y: 0, width: 0, height: 0 };
  }

  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;

  for (const frame of frames) {
    minX = Math.min(minX, frame.x);
    minY = Math.min(minY, frame.y);
    maxX = Math.max(maxX, frame.x + frame.width);
    maxY = Math.max(maxY, frame.y + frame.height);
  }

  return {
    x: minX,
    y: minY,
    width: maxX - minX,
    height: maxY - minY,
  };
}

/**
 * Find the best insertion point for a new frame
 */
export function findBestInsertionPoint(
  referenceFrame: FrameNode,
  direction: 'right' | 'below' = 'right',
  spacing: number = 100
): { x: number; y: number } {
  if (direction === 'right') {
    return {
      x: referenceFrame.x + referenceFrame.width + spacing,
      y: referenceFrame.y,
    };
  } else {
    return {
      x: referenceFrame.x,
      y: referenceFrame.y + referenceFrame.height + spacing,
    };
  }
}

/**
 * Check if a node is a main component
 */
export function isMainComponent(node: SceneNode): boolean {
  return node.type === 'COMPONENT' || node.type === 'COMPONENT_SET';
}

/**
 * Check if a frame contains component instances
 */
export function containsComponentInstances(frame: FrameNode): boolean {
  function traverse(node: SceneNode): boolean {
    if (node.type === 'INSTANCE') {
      return true;
    }
    if ('children' in node) {
      for (const child of node.children) {
        if (traverse(child as SceneNode)) {
          return true;
        }
      }
    }
    return false;
  }

  for (const child of frame.children) {
    if (traverse(child as SceneNode)) {
      return true;
    }
  }

  return false;
}

/**
 * Get the parent frame of a node if it exists
 */
export function getParentFrame(node: SceneNode): FrameNode | null {
  let parent = node.parent;
  while (parent) {
    if (parent.type === 'FRAME' || parent.type === 'COMPONENT' || parent.type === 'INSTANCE') {
      return parent as FrameNode;
    }
    parent = parent.parent;
  }
  return null;
}
