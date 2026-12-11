import { gameEngine, type GameSnapshot } from '../game/engine';

interface PauseMenuProps {
  snap: GameSnapshot;
}

export function PauseMenu({ snap }: PauseMenuProps) {
  const { journal } = snap;

  const blurIfButton = (e: React.MouseEvent<HTMLDivElement>) => {
    const btn = (e.target as HTMLElement).closest('button');
    if (btn) btn.blur();
  };

  return (
    <div
      id="menu"
      onClick={(e) => {
        blurIfButton(e);
        if ((e.target as HTMLElement).id === 'menu') gameEngine.closeMenu();
      }}
    >
      <div className="panel menu-card">
        <h2>Paused</h2>
        <p className="hint">The world keeps living while you rest.</p>

        <div className="journal" id="journal">
          <h3>Our little journal</h3>
          <div className="jr">
            <span>Together with</span>
            <b>{journal.partnerText}</b>
          </div>
          <div className="jr">
            <span>Hidden hearts found</span>
            <b>
              {journal.heartsFound} / {journal.heartsTotal}
            </b>
          </div>
          <div className="jr">
            <span>Flowers gathered together</span>
            <b>{journal.togetherFlowers}</b>
          </div>
          <div className="jr">
            <span>Flowers in your bouquet</span>
            <b>{journal.bouquetCount}</b>
          </div>
          <div className="jr">
            <span>Flowers given / received</span>
            <b>
              {journal.given} / {journal.received}
            </b>
          </div>
          <div className="jr">
            <span>Wishes made</span>
            <b>{journal.wishes}</b>
          </div>
          <div className="jr">
            <span>Initials carved</span>
            <b>{journal.carvedText}</b>
          </div>
          <div className="jr">
            <span>Places discovered</span>
            <b>
              {journal.visitedCount} / {journal.totalPlaces}
            </b>
          </div>

          <div className="places">
            {journal.places.map((p) => `${p.visited ? '✓ ' : '· '}${p.name}`).join('   ')}
          </div>

          <details className="journal-sub">
            <summary>
              Bouquet &amp; Couple Quests ({journal.quests.filter((q) => q.done).length}/
              {journal.quests.length})
            </summary>
            <div style={{ marginTop: '6px' }}>
              {journal.bouquetItems.length > 0 ? (
                <div style={{ marginBottom: '6px', fontSize: '12px' }}>
                  Bouquet:{' '}
                  {journal.bouquetItems
                    .map((item) => `${item.emoji} ${item.label} ×${item.count}`)
                    .join(' · ')}
                </div>
              ) : (
                <div style={{ marginBottom: '6px', fontSize: '12px', color: 'var(--ink-soft)' }}>
                  Bouquet is empty — pick flowers around Rose Garden &amp; Sakura Hill.
                </div>
              )}
              {journal.quests.map((q) => (
                <div key={q.id} className={`quest-row${q.done ? ' done' : ''}`} title={q.description}>
                  <span>
                    {q.done ? '✓ ' : '○ '}
                    {q.title}
                  </span>
                  <span>
                    {q.progress}/{q.target}
                  </span>
                </div>
              ))}
            </div>
          </details>
        </div>

        <div className="menu-btns">
          <button
            type="button"
            className="btn primary"
            id="mResume"
            onClick={() => gameEngine.closeMenu()}
          >
            Resume
          </button>

          <div className="two">
            <button
              type="button"
              className="btn"
              id="mSound"
              onClick={() => gameEngine.toggleSound()}
            >
              Sound: {snap.soundEnabled ? 'On' : 'Off'}
            </button>
            <button
              type="button"
              className="btn"
              id="mMusic"
              onClick={() => gameEngine.toggleMusic()}
            >
              Music: {snap.musicOn ? 'On' : 'Off'}
            </button>
          </div>

          <button
            type="button"
            className="btn"
            id="mIntimate"
            title="When off, tender-moment requests are declined automatically"
            onClick={() => gameEngine.toggleIntimate()}
          >
            Tender moments: {snap.couple.intimateEnabled ? 'On' : 'Off'}
          </button>

          {snap.couple.intimateEnabled && (
            <button
              type="button"
              className="btn"
              id="mShowTender"
              title="When off, tender scenes in bed fade to black on your screen"
              onClick={() => gameEngine.toggleShowTender()}
            >
              Show tender scenes: {snap.couple.showTender ? 'On' : 'Off'}
            </button>
          )}

          {snap.couple.intimateEnabled && (
            <button
              type="button"
              className="btn"
              id="mInsist"
              title={`When on, ${snap.partnerName || 'your partner'} can keep tapping to win you over for tender moments too (you can still push back or say no)`}
              onClick={() => gameEngine.toggleInsistIntimate()}
            >
              Let {snap.partnerName || 'partner'} insist on tender moments: {snap.couple.insistIntimate ? 'On' : 'Off'}
            </button>
          )}

          <button
            type="button"
            className="btn"
            id="mPhoto"
            onClick={() => {
              gameEngine.closeMenu();
              setTimeout(() => gameEngine.takePhoto(), 60);
            }}
          >
            📷 Take a photo
          </button>

          <details className="ctl">
            <summary>Controls</summary>
            <div className="keys">
              <span>
                <kbd>WASD</kbd>
                <kbd>↑↓←→</kbd>
              </span>
              <span>Move</span>
              <span>
                <kbd>Shift</kbd>
              </span>
              <span>Run</span>
              <span>
                <kbd>E</kbd>
              </span>
              <span>Interact (sit, enter, pick, wish…)</span>
              <span>
                <kbd>Space</kbd>
              </span>
              <span>Hug when close, otherwise hop</span>
              <span>
                <kbd>H</kbd>
              </span>
              <span>Hold hands</span>
              <span>
                <kbd>1</kbd>–<kbd>0</kbd>
              </span>
              <span>Emotes</span>
              <span>
                <kbd>Enter</kbd>
              </span>
              <span>Chat</span>
              <span>
                <kbd>M</kbd> / <kbd>P</kbd>
              </span>
              <span>Map / Photo</span>
              <span>
                <kbd>Esc</kbd>
              </span>
              <span>Close menus</span>
            </div>
          </details>

          <button
            type="button"
            className="btn danger"
            id="mLeave"
            onClick={() => gameEngine.leaveToMenu('You disconnected. Come back soon 💕')}
          >
            Disconnect
          </button>
        </div>
      </div>
    </div>
  );
}
