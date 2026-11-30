import { BOARD_COLS, BOARD_ROWS } from '../constants';
import type { MapLayoutDef, PointWu, RectWu } from '../types/domain';

export const MAP_LAYOUTS: Record<number, MapLayoutDef> = {
  // Chapter 1: Phòng Bếp — S_CURVE
  1: {
    chapterId: 1,
    mapType: 'S_CURVE',
    cornerRadiusWu: 18,
    lanes: [
      [
        { x: 24, y: 36 },
        { x: 336, y: 36 },
        { x: 336, y: 162 },
        { x: 24, y: 162 },
        { x: 24, y: 452 },
        { x: 326, y: 452 },
      ],
    ],
    spawnGates: [{ x: 24, y: 36 }],
    potPos: { x: 326, y: 452 },
    cannonPos: { x: 180, y: 120 },
    playerBoardRect: { x: 52, y: 194, w: 264, h: 210 },
    partnerMiniRect: { x: 104, y: 56, w: 152, h: 36 },
  },

  // Chapter 2: Phòng Khách Đêm Flash Sale — ZIGZAG
  2: {
    chapterId: 2,
    mapType: 'ZIGZAG',
    cornerRadiusWu: 16,
    lanes: [
      [
        { x: 24, y: 34 },
        { x: 78, y: 126 },
        { x: 78, y: 34 },
        { x: 282, y: 34 },
        { x: 282, y: 126 },
        { x: 336, y: 34 },
        { x: 336, y: 164 },
        { x: 24, y: 164 },
        { x: 24, y: 452 },
        { x: 326, y: 452 },
      ],
    ],
    spawnGates: [{ x: 24, y: 34 }],
    potPos: { x: 326, y: 452 },
    cannonPos: { x: 180, y: 120 },
    playerBoardRect: { x: 54, y: 198, w: 262, h: 206 },
    partnerMiniRect: { x: 108, y: 56, w: 144, h: 36 },
  },

  // Chapter 3: Sân Thượng Mùa Nồm — TRIPLE_FORK (2 cổng trên hội tụ ở trục giữa)
  3: {
    chapterId: 3,
    mapType: 'TRIPLE_FORK',
    cornerRadiusWu: 18,
    lanes: [
      [
        { x: 24, y: 34 },
        { x: 82, y: 158 },
        { x: 180, y: 158 },
        { x: 24, y: 174 },
        { x: 24, y: 452 },
        { x: 326, y: 452 },
      ],
      [
        { x: 336, y: 34 },
        { x: 278, y: 158 },
        { x: 180, y: 158 },
        { x: 24, y: 174 },
        { x: 24, y: 452 },
        { x: 326, y: 452 },
      ],
    ],
    spawnGates: [
      { x: 24, y: 34 },
      { x: 336, y: 34 },
    ],
    potPos: { x: 326, y: 452 },
    cannonPos: { x: 180, y: 158 },
    playerBoardRect: { x: 54, y: 204, w: 262, h: 202 },
    partnerMiniRect: { x: 108, y: 42, w: 144, h: 42 },
  },

  // Chapter 4: Phòng Tắm — SPIRAL (Nồi ở trung tâm vòng xoáy trên)
  4: {
    chapterId: 4,
    mapType: 'SPIRAL',
    cornerRadiusWu: 18,
    lanes: [
      [
        { x: 22, y: 30 },
        { x: 338, y: 30 },
        { x: 338, y: 454 },
        { x: 22, y: 454 },
        { x: 22, y: 166 },
        { x: 298, y: 166 },
        { x: 298, y: 124 },
        { x: 180, y: 124 },
      ],
    ],
    spawnGates: [{ x: 22, y: 30 }],
    potPos: { x: 180, y: 124 },
    cannonPos: { x: 298, y: 145 },
    playerBoardRect: { x: 52, y: 200, w: 256, h: 208 },
    partnerMiniRect: { x: 64, y: 56, w: 144, h: 34 },
  },

  // Chapter 5: Phòng Ngủ Lúc 0h — S_CURVE đảo chiều ngang
  5: {
    chapterId: 5,
    mapType: 'S_CURVE',
    cornerRadiusWu: 18,
    lanes: [
      [
        { x: 336, y: 36 },
        { x: 24, y: 36 },
        { x: 24, y: 162 },
        { x: 336, y: 162 },
        { x: 336, y: 452 },
        { x: 34, y: 452 },
      ],
    ],
    spawnGates: [{ x: 336, y: 36 }],
    potPos: { x: 34, y: 452 },
    cannonPos: { x: 180, y: 162 },
    playerBoardRect: { x: 44, y: 194, w: 264, h: 210 },
    partnerMiniRect: { x: 104, y: 68, w: 152, h: 42 },
  },

  // Chapter 6: Chợ Tết — DUAL_GATE (2 cổng dồn về Đại Bác giữa)
  6: {
    chapterId: 6,
    mapType: 'DUAL_GATE',
    cornerRadiusWu: 18,
    lanes: [
      [
        { x: 24, y: 34 },
        { x: 96, y: 158 },
        { x: 180, y: 158 },
        { x: 24, y: 174 },
        { x: 24, y: 452 },
        { x: 326, y: 452 },
      ],
      [
        { x: 336, y: 34 },
        { x: 264, y: 158 },
        { x: 180, y: 158 },
        { x: 24, y: 174 },
        { x: 24, y: 452 },
        { x: 326, y: 452 },
      ],
    ],
    spawnGates: [
      { x: 24, y: 34 },
      { x: 336, y: 34 },
    ],
    potPos: { x: 326, y: 452 },
    cannonPos: { x: 180, y: 158 },
    playerBoardRect: { x: 54, y: 204, w: 262, h: 202 },
    partnerMiniRect: { x: 112, y: 44, w: 136, h: 42 },
  },

  // Chapter 7: Hẻm Nhà Mùa Mưa Ngập — SHIFTING_CONVEYOR (Đổi lối giữa trận)
  7: {
    chapterId: 7,
    mapType: 'SHIFTING_CONVEYOR',
    cornerRadiusWu: 16,
    lanes: [
      [
        { x: 24, y: 36 },
        { x: 336, y: 36 },
        { x: 336, y: 162 },
        { x: 24, y: 162 },
        { x: 24, y: 452 },
        { x: 326, y: 452 },
      ],
    ],
    spawnGates: [{ x: 24, y: 36 }],
    potPos: { x: 326, y: 452 },
    cannonPos: { x: 180, y: 162 },
    playerBoardRect: { x: 54, y: 198, w: 260, h: 204 },
    partnerMiniRect: { x: 104, y: 68, w: 152, h: 42 },
    shiftEvents: [
      {
        triggerWave: 6,
        announcementKey: 'combat:pathShiftDetour',
        lanes: [
          [
            { x: 24, y: 36 },
            { x: 336, y: 36 },
            { x: 336, y: 136 },
            { x: 180, y: 136 },
            { x: 180, y: 164 },
            { x: 24, y: 164 },
            { x: 24, y: 452 },
            { x: 326, y: 452 },
          ],
        ],
      },
    ],
  },

  // Chapter 8: Vũ Trụ Vô Tri — SPIRAL Vũ Trụ
  8: {
    chapterId: 8,
    mapType: 'SPIRAL',
    cornerRadiusWu: 18,
    lanes: [
      [
        { x: 22, y: 30 },
        { x: 338, y: 30 },
        { x: 338, y: 454 },
        { x: 22, y: 454 },
        { x: 22, y: 166 },
        { x: 298, y: 166 },
        { x: 298, y: 124 },
        { x: 180, y: 124 },
      ],
    ],
    spawnGates: [{ x: 22, y: 30 }],
    potPos: { x: 180, y: 124 },
    cannonPos: { x: 298, y: 145 },
    playerBoardRect: { x: 52, y: 200, w: 256, h: 208 },
    partnerMiniRect: { x: 64, y: 56, w: 144, h: 34 },
  },
};

export function getMapLayout(chapterId: number): MapLayoutDef {
  return MAP_LAYOUTS[chapterId] ?? MAP_LAYOUTS[1];
}

export function getActiveMapLanes(layout: MapLayoutDef, wave: number): PointWu[][] {
  if (!layout.shiftEvents || layout.shiftEvents.length === 0) {
    return layout.lanes;
  }
  let chosen = layout.lanes;
  for (const ev of layout.shiftEvents) {
    if (wave >= ev.triggerWave) {
      chosen = ev.lanes;
    }
  }
  return chosen;
}

export function getBoardCellRectWu(layout: MapLayoutDef, slotIndex: number, gapWu = 3): RectWu {
  const col = slotIndex % BOARD_COLS;
  const row = Math.floor(slotIndex / BOARD_COLS);
  const b = layout.playerBoardRect;
  const cellW = (b.w - gapWu * (BOARD_COLS - 1)) / BOARD_COLS;
  const cellH = (b.h - gapWu * (BOARD_ROWS - 1)) / BOARD_ROWS;
  return {
    x: b.x + col * (cellW + gapWu),
    y: b.y + row * (cellH + gapWu),
    w: cellW,
    h: cellH,
  };
}

export function getBoardCellCenterWu(layout: MapLayoutDef, slotIndex: number, gapWu = 3): PointWu {
  const r = getBoardCellRectWu(layout, slotIndex, gapWu);
  return {
    x: r.x + r.w * 0.5,
    y: r.y + r.h * 0.5,
  };
}
