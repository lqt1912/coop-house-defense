import {
  BOARD_TOTAL_SLOTS,
  REROLL_VOTE_COST_GOLD,
  type TargetPriority,
  type VoteCardDef,
} from '@shared/protocol';
import { CHAPTER_MAP } from '@shared/data/chapters';
import {
  getSvgMarkup,
  iconBolt,
  iconCannon,
  iconCoin,
  iconDice,
  iconHammer,
  iconHand,
  iconHeart,
} from '../assets/sprites';
import {
  appState,
  buildWavePreview,
  calculateSellRefund,
  canMergeCells,
  escapeHtml,
  getTowerDisplay,
  isCoopOrFtue,
} from '../state/store';

function getPriorityShortLabel(prio: TargetPriority): string {
  if (prio === 'STRONGEST') return 'Máu+';
  if (prio === 'LOWEST_HP') return 'Máu-';
  return 'Đầu';
}

export function renderBattleScreen(): string {
  const m = appState.match!;
  const chapter = CHAPTER_MAP[m.chapterId] ?? CHAPTER_MAP[1];
  const isCoop = isCoopOrFtue(m);
  const onMoveCd = m.elapsedMs < m.moveCooldownUntilMs;
  const onSendCd = m.elapsedMs < m.reinforcementCooldownUntilMs;
  const selectedCell = appState.selectedBoardIdx !== null ? m.board[appState.selectedBoardIdx] : null;
  const ultReady = m.sharedUltimateGauge >= 100;
  const wavePreview = buildWavePreview(m);
  const canCallEarly = m.wave < m.maxWaves && m.mode !== 'FTUE';

  const fusionPairIndices = new Set<number>();
  const mergePairIndices = new Set<number>();
  for (let i = 0; i < BOARD_TOTAL_SLOTS; i++) {
    const a = m.board[i];
    if (a?.kind !== 'TOWER') continue;
    for (let j = i + 1; j < BOARD_TOTAL_SLOTS; j++) {
      const b = m.board[j];
      if (b?.kind !== 'TOWER') continue;
      const kind = canMergeCells(a, b);
      if (kind === 'FUSION') {
        fusionPairIndices.add(i);
        fusionPairIndices.add(j);
      } else if (kind === 'STAR') {
        mergePairIndices.add(i);
        mergePairIndices.add(j);
      }
    }
  }

  const modeTag =
    m.mode === 'TOWER'
      ? `T.${m.towerFloor}`
      : m.mode === 'DAILY'
        ? 'Ngày'
        : `Ch.${chapter.id}`;

  const canRerollVote = !m.voteRerolled && m.gold >= REROLL_VOTE_COST_GOLD;

  return `
    <section class="battle-wrap">
      <header class="battle-hud">
        <button id="btn-exit-battle" class="btn-3d btn-cream" style="padding:0 10px;border-width:2px;box-shadow:0 2px 0 #3B2010;font-size:12px;">Thoát</button>
        <div class="currency-chip">
          <span style="width:14px;height:14px;display:inline-block;">${iconHeart()}</span>
          <span id="hud-hp">${m.houseHp}/${m.maxHouseHp}</span>
        </div>
        <div class="currency-chip" style="color:#FDE68A;">
          <span id="hud-wave">${modeTag} · W${m.wave}/${m.maxWaves}</span>
        </div>
        <div class="currency-chip" style="background:#F59E0B;color:#3B2010;">
          <span style="width:14px;height:14px;display:inline-block;">${iconCoin()}</span>
          <span id="hud-gold">${m.gold}</span>
        </div>
        <button id="btn-cycle-speed" class="btn-3d btn-orange" style="min-width:44px;padding:0 8px;border-width:2px;box-shadow:0 2px 0 #3B2010;font-size:12px;">${appState.matchSpeed}x</button>
      </header>

      <div class="battle-subhud">
        <div class="partner-strip" style="display:flex;align-items:center;gap:5px;min-width:0;flex:1;">
          ${
            isCoop
              ? `
            <span style="width:7px;height:7px;border-radius:999px;background:#22C55E;flex-shrink:0;"></span>
            <span id="hud-partner" style="white-space:nowrap;overflow:hidden;text-overflow:ellipsis;font-size:10px;">
              ${m.mode === 'COOP' && appState.activeRoomCode ? `Phòng ${escapeHtml(appState.activeRoomCode)} · ` : ''}${escapeHtml(appState.coopPartner.name)}
            </span>
          `
              : `<span id="hud-wave-preview" style="white-space:nowrap;overflow:hidden;text-overflow:ellipsis;font-size:10px;color:#FDE68A;">${escapeHtml(wavePreview.summary)}</span>`
          }
        </div>
        <div style="display:flex;align-items:center;gap:6px;flex-shrink:0;">
          <span id="hud-move-cd" style="font-size:10px;color:${onMoveCd ? '#F59E0B' : '#22C55E'};">${onMoveCd ? `Dời: ${Math.ceil((m.moveCooldownUntilMs - m.elapsedMs) / 1000)}s` : 'Dời: Sẵn'}</span>
          ${
            canCallEarly
              ? `<button id="btn-call-wave-early" class="btn-3d btn-gold" style="padding:2px 8px;font-size:10px;border-width:2px;box-shadow:0 2px 0 #3B2010;">Gọi sớm +15g</button>`
              : ''
          }
        </div>
      </div>

      ${
        m.mode === 'FTUE'
          ? `
        <div class="ftue-coach">
          <div style="display:flex;align-items:center;gap:6px;min-width:0;">
            <span style="width:18px;height:18px;display:inline-block;flex-shrink:0;" class="anim-hand">${iconHand()}</span>
            <span class="pill" style="background:#F59E0B;color:#3B2010;">Bước ${appState.ftueStep}/4</span>
            <span style="font-size:11px;font-weight:900;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">
              ${
                appState.ftueStep === 1
                  ? `Bấm TRIỆU HỒI 2 lần (${appState.ftueSummons}/2)`
                  : appState.ftueStep === 2
                    ? 'Kéo 2 Vịt 1★ ghép thành 2★!'
                    : appState.ftueStep === 3
                      ? 'Kéo Quạt 3★ (Viện Trợ 1) lên Gà Hét 3★!'
                      : 'Nhận Quà Tân Thủ!'
              }
            </span>
          </div>
          <button id="btn-skip-ftue" class="btn-3d btn-cream" style="padding:2px 10px;font-size:11px;white-space:nowrap;flex-shrink:0;">Bỏ qua</button>
        </div>
      `
          : ''
      }

      <div class="unified-arena-wrap">
        <canvas id="battle-canvas"></canvas>

        <button id="btn-dock-cannon" class="cannon-float-btn" title="Góp 25g bắn Đại Bác Chung">
          <span style="width:18px;height:18px;display:inline-block;">${iconCannon()}</span>
          <span id="hud-cannon-label">Pháo ${m.cannonContribution}/50g</span>
        </button>

        <div class="board-grid-embedded">
          ${m.board
            .map((cell, idx) => {
              const isSelected = appState.selectedBoardIdx === idx;
              const isFusionHint = fusionPairIndices.has(idx);
              const isMergeHint = mergePairIndices.has(idx);
              const isFtueHighlight =
                m.mode === 'FTUE' &&
                m.board[idx]?.kind === 'TOWER' &&
                (appState.ftueStep === 2 || appState.ftueStep === 3);

              if (cell === null) {
                return `<button class="board-cell" data-board-idx="${idx}" aria-label="Ô trống ${idx + 1}"></button>`;
              }

              if (cell.kind === 'CLUTTER') {
                const afford = m.gold >= cell.cleanCostGold;
                return `
                  <button class="board-cell is-clutter ${afford ? 'can-afford' : ''}" data-board-idx="${idx}" title="${escapeHtml(cell.propName)}">
                    <div style="width:20px;height:20px;">${getSvgMarkup(cell.svgPath, cell.propName)}</div>
                    <span style="font-size:8px;font-weight:900;background:${afford ? '#15803D' : '#3B2010'};color:#FFF8EC;padding:0 4px;border-radius:999px;">Mở · ${cell.cleanCostGold}g</span>
                  </button>
                `;
              }

              const disp = getTowerDisplay(cell.towerId, cell.stars);
              const hintClass = isFusionHint ? 'hint-purple' : isMergeHint ? 'hint-green' : '';
              return `
                <button
                  class="board-cell has-tower star-${cell.stars} ${isSelected ? 'is-selected' : ''} ${hintClass} ${isFtueHighlight ? 'ftue-spotlight-ring' : ''}"
                  data-board-idx="${idx}"
                  aria-label="${escapeHtml(disp.name)} ${cell.stars} sao"
                >
                  <div style="width:30px;height:30px;">${getSvgMarkup(disp.svgPath, disp.name)}</div>
                  <span style="position:absolute;top:1px;right:2px;background:#3B2010;color:#FDE68A;font-size:8px;font-weight:900;padding:0 3px;border-radius:999px;">${cell.stars}★</span>
                  ${
                    isMergeHint && !isFusionHint
                      ? `<span style="position:absolute;bottom:1px;right:2px;background:#15803D;color:#FFFFFF;font-size:7px;font-weight:900;padding:0 3px;border-radius:6px;">Ghép!</span>`
                      : ''
                  }
                  ${cell.gifted ? `<span style="position:absolute;bottom:1px;left:2px;background:#F472B6;color:#3B2010;font-size:7px;font-weight:900;padding:0 3px;border-radius:6px;">VT</span>` : ''}
                </button>
              `;
            })
            .join('')}
        </div>

        <canvas id="battle-fx-canvas"></canvas>
      </div>

      <div class="coop-mid-bar">
        ${
          selectedCell?.kind === 'TOWER' && appState.selectedBoardIdx !== null
            ? `
          <button id="btn-inspect-selected" class="btn-3d btn-blue btn-compact" style="flex:1 1 0;">? Xem</button>
          <button id="btn-cycle-priority" class="btn-3d btn-teal btn-compact" style="flex:1 1 0;" title="Đổi mục tiêu ưu tiên">${getPriorityShortLabel(selectedCell.targetPriority)}</button>
          ${
            isCoop
              ? `<button id="btn-send-selected" class="btn-3d btn-pink btn-compact" style="flex:1 1 0;" ${onSendCd ? 'disabled' : ''}>
                  ${onSendCd ? `${Math.ceil((m.reinforcementCooldownUntilMs - m.elapsedMs) / 1000)}s` : 'Gửi bạn'}
                </button>`
              : ''
          }
          <button id="btn-sell-selected" class="btn-3d btn-red btn-compact" style="flex:1.15 1 0;">Bán +${calculateSellRefund(m.summonCost, selectedCell.stars)}g</button>
          <button id="btn-fire-ultimate" class="btn-3d ${ultReady ? 'btn-chili hud-stroke' : 'btn-cream'} btn-compact" style="flex:1.15 1 0;" ${!ultReady ? 'disabled' : ''}>
            <span id="hud-ult-pct">${ultReady ? 'SIÊU CHẢO!' : `Chảo ${Math.round(m.sharedUltimateGauge)}%`}</span>
          </button>
        `
            : `
          ${
            isCoop
              ? `
            <div class="reinforce-pair">
              ${([0, 1] as const)
                .map((slotIdx) => {
                  const slot = m.reinforcements[slotIdx];
                  const isSelected = appState.selectedReinforceSlot === slotIdx;
                  const isFtueTarget =
                    m.mode === 'FTUE' && appState.ftueStep === 3 && slotIdx === 0 && Boolean(slot.tower);
                  if (!slot.tower) {
                    return `<div class="reinforce-slot" data-reinforce-slot="${slotIdx}"><span style="font-size:8px;font-weight:900;color:#78350F;">Viện Trợ ${slotIdx + 1}</span></div>`;
                  }
                  const disp = getTowerDisplay(slot.tower.towerId, slot.tower.stars);
                  return `
                    <button class="reinforce-slot has-unit ${isFtueTarget ? 'ftue-spotlight-ring' : ''}" data-reinforce-slot="${slotIdx}" style="border-color:${isSelected ? '#1D4ED8' : '#BE123C'};">
                      <div style="width:24px;height:24px;">${getSvgMarkup(disp.svgPath, disp.name)}</div>
                      <span style="position:absolute;top:-4px;right:-3px;background:#3B2010;color:#FDE68A;font-size:8px;font-weight:900;padding:0 3px;border-radius:999px;">${slot.tower.stars}★</span>
                      <span style="position:absolute;bottom:-4px;left:2px;background:#15803D;color:#FFFFFF;font-size:7px;font-weight:900;padding:0 3px;border-radius:6px;">Kéo xuống!</span>
                    </button>
                  `;
                })
                .join('')}
            </div>
          `
              : `<span class="pill" style="background:#FFF8EC;font-size:10px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${escapeHtml(chapter.bossHint)}</span>`
          }
          <button id="btn-fire-ultimate" class="btn-3d ${ultReady ? 'btn-chili hud-stroke' : 'btn-cream'} btn-compact" style="padding:4px 8px;flex-shrink:0;" ${!ultReady ? 'disabled' : ''}>
            <span id="hud-ult-pct">${ultReady ? 'SIÊU CHẢO!' : `Chảo ${Math.round(m.sharedUltimateGauge)}%`}</span>
          </button>
        `
        }
      </div>

      <div class="battle-dock">
        ${
          isCoop
            ? `
          <button id="btn-dock-gold" class="btn-3d btn-green" style="flex-direction:column;gap:1px;padding:3px;">
            <span style="width:15px;height:15px;display:block;">${iconCoin()}</span>
            <span style="font-size:10px;">Gửi 50g</span>
          </button>
        `
            : `
          <button id="btn-dock-clean" class="btn-3d btn-teal" style="flex-direction:column;gap:1px;padding:3px;">
            <span style="width:15px;height:15px;display:block;">${iconBolt()}</span>
            <span style="font-size:10px;">Dọn Rác</span>
          </button>
        `
        }

        <button id="btn-dock-summon" class="btn-3d btn-gold ${m.mode === 'FTUE' && appState.ftueStep === 1 ? 'ftue-spotlight-ring' : ''}" style="padding:3px 10px;">
          <span style="width:20px;height:20px;display:inline-block;flex-shrink:0;">${iconDice()}</span>
          <div style="text-align:left;">
            <div style="font-size:13px;font-weight:900;">TRIỆU HỒI</div>
            <div style="font-size:10px;font-weight:900;color:#78350F;">${m.summonCost} Vàng</div>
          </div>
        </button>

        ${
          isCoop
            ? `
          <button id="btn-dock-bonk" class="btn-3d btn-cream" style="flex-direction:column;gap:1px;padding:3px;">
            <span style="width:15px;height:15px;display:block;">${iconHammer()}</span>
            <span style="font-size:10px;">Nhắc!</span>
          </button>
        `
            : `
          <button id="btn-dock-cannon-solo" class="btn-3d btn-orange" style="flex-direction:column;gap:1px;padding:3px;">
            <span style="width:15px;height:15px;display:block;">${iconCannon()}</span>
            <span style="font-size:10px;">Pháo 25g</span>
          </button>
        `
        }
      </div>

      ${
        m.pendingVoteOptions && m.pendingVoteOptions.length > 0
          ? `
        <div class="modal-overlay">
          <div class="modal-card" role="dialog" aria-modal="true" style="gap:10px;">
            <div style="text-align:center;">
              <span class="pill" style="background:#BE123C;color:#FFFFFF;">BẦU CHỌN THẺ CHIẾN THUẬT</span>
              <div style="font-size:16px;font-weight:900;margin-top:4px;">Chọn 1 trong 3 Thẻ Đợt ${m.wave}</div>
            </div>
            ${m.pendingVoteOptions
              .map(
                (card: VoteCardDef) => `
              <button data-vote-card="${card.id}" class="btn-3d btn-white" style="width:100%;flex-direction:column;align-items:flex-start;padding:10px 12px;text-align:left;">
                <div style="display:flex;align-items:center;justify-content:space-between;width:100%;">
                  <span style="font-size:14px;font-weight:900;">${escapeHtml(card.title)}</span>
                  <span class="pill" style="background:#FDE68A;">${card.category}</span>
                </div>
                <span style="font-size:12px;font-weight:700;color:#78350F;">${escapeHtml(card.desc)}</span>
              </button>
            `,
              )
              .join('')}
            <button id="btn-reroll-vote" class="btn-3d btn-gold" style="width:100%;font-size:13px;" ${!canRerollVote ? 'disabled' : ''}>
              ${m.voteRerolled ? 'Đã Đổi Bài Đợt Này' : `Đổi Bài Khác (${REROLL_VOTE_COST_GOLD} Vàng)`}
            </button>
          </div>
        </div>
      `
          : ''
      }
    </section>
  `;
}
