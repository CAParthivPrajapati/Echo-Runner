/**
 * Geometry and swept collision detection helpers.
 * Prevents tunneling for fast-moving players/echoes/rotating bars.
 */

export function clamp(val, min, max) {
    return val < min ? min : val > max ? max : val;
}

export function distSq(ax, ay, bx, by) {
    const dx = bx - ax;
    const dy = by - ay;
    return dx * dx + dy * dy;
}

export function dist(ax, ay, bx, by) {
    return Math.hypot(bx - ax, by - ay);
}

/**
 * Closest point on segment AB to point P.
 */
export function closestPointOnSegment(px, py, ax, ay, bx, by) {
    const abx = bx - ax;
    const aby = by - ay;
    const lenSq = abx * abx + aby * aby;
    if (lenSq < 1e-8) return { x: ax, y: ay, t: 0 };
    const t = clamp(((px - ax) * abx + (py - ay) * aby) / lenSq, 0, 1);
    return { x: ax + abx * t, y: ay + aby * t, t };
}

/**
 * Swept circle vs circle test using relative motion over a frame.
 * Detects collision even if entities pass through each other between frames.
 */
export function sweptCircleCircle(
    aPrevX, aPrevY, aX, aY, aRadius,
    bPrevX, bPrevY, bX, bY, bRadius
) {
    const r = aRadius + bRadius;
    const rSq = r * r;

    // Fast static check at endpoints
    if (distSq(aX, aY, bX, bY) <= rSq) return true;
    if (distSq(aPrevX, aPrevY, bPrevX, bPrevY) <= rSq) return true;

    // Relative motion segment of A in B's frame
    const rx0 = aPrevX - bPrevX;
    const ry0 = aPrevY - bPrevY;
    const vx = (aX - bX) - rx0;
    const vy = (aY - bY) - ry0;

    const vv = vx * vx + vy * vy;
    if (vv < 1e-8) return false;

    const t = clamp(-(rx0 * vx + ry0 * vy) / vv, 0, 1);
    const cx = rx0 + vx * t;
    const cy = ry0 + vy * t;
    return (cx * cx + cy * cy) <= rSq;
}

/**
 * Static circle vs axis-aligned rectangle (x, y is top-left).
 */
export function circleRect(cx, cy, radius, rx, ry, rw, rh) {
    const closestX = clamp(cx, rx, rx + rw);
    const closestY = clamp(cy, ry, ry + rh);
    return distSq(cx, cy, closestX, closestY) <= radius * radius;
}

/**
 * Resolve circle push-out from an AABB so player glides cleanly along walls.
 */
export function resolveCircleRect(circle, rect) {
    const closestX = clamp(circle.x, rect.x, rect.x + rect.w);
    const closestY = clamp(circle.y, rect.y, rect.y + rect.h);
    const dx = circle.x - closestX;
    const dy = circle.y - closestY;
    const dSq = dx * dx + dy * dy;

    if (dSq >= circle.radius * circle.radius) {
        return false;
    }

    if (dSq > 1e-6) {
        const d = Math.sqrt(dSq);
        const overlap = circle.radius - d;
        circle.x += (dx / d) * overlap;
        circle.y += (dy / d) * overlap;
    } else {
        // Center is inside rect — push out along shallowest axis
        const left = Math.abs(circle.x - rect.x);
        const right = Math.abs(rect.x + rect.w - circle.x);
        const top = Math.abs(circle.y - rect.y);
        const bottom = Math.abs(rect.y + rect.h - circle.y);
        const minSide = Math.min(left, right, top, bottom);
        if (minSide === left) circle.x = rect.x - circle.radius;
        else if (minSide === right) circle.x = rect.x + rect.w + circle.radius;
        else if (minSide === top) circle.y = rect.y - circle.radius;
        else circle.y = rect.y + rect.h + circle.radius;
    }
    return true;
}

/**
 * Circle vs oriented capsule/bar (for rotating obstacles).
 */
export function circleCapsule(cx, cy, cRadius, ax, ay, bx, by, halfThickness) {
    const pt = closestPointOnSegment(cx, cy, ax, ay, bx, by);
    const r = cRadius + halfThickness;
    return distSq(cx, cy, pt.x, pt.y) <= r * r;
}

/**
 * Resolve circle push-out from a capsule/rotating bar.
 */
export function resolveCircleCapsule(circle, ax, ay, bx, by, halfThickness) {
    const pt = closestPointOnSegment(circle.x, circle.y, ax, ay, bx, by);
    const dx = circle.x - pt.x;
    const dy = circle.y - pt.y;
    const minDist = circle.radius + halfThickness;
    const dSq = dx * dx + dy * dy;
    if (dSq >= minDist * minDist) return false;

    if (dSq > 1e-6) {
        const d = Math.sqrt(dSq);
        const overlap = minDist - d;
        circle.x += (dx / d) * overlap;
        circle.y += (dy / d) * overlap;
    } else {
        // Perpendicular fallback
        const sx = bx - ax;
        const sy = by - ay;
        const slen = Math.hypot(sx, sy) || 1;
        circle.x += (-sy / slen) * minDist;
        circle.y += (sx / slen) * minDist;
    }
    return true;
}

/**
 * Keep circle strictly inside arena inner bounds.
 */
export function clampToArena(entity, arena, margin = 0) {
    const minX = arena.wallThickness + entity.radius + margin;
    const maxX = arena.width - arena.wallThickness - entity.radius - margin;
    const minY = arena.wallThickness + entity.radius + margin;
    const maxY = arena.height - arena.wallThickness - entity.radius - margin;
    let hitWall = false;

    if (entity.x < minX) {
        entity.x = minX;
        hitWall = true;
    } else if (entity.x > maxX) {
        entity.x = maxX;
        hitWall = true;
    }
    if (entity.y < minY) {
        entity.y = minY;
        hitWall = true;
    } else if (entity.y > maxY) {
        entity.y = maxY;
        hitWall = true;
    }
    return hitWall;
}
