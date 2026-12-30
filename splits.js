/**
 * splits.js - shared "Race splits" table for the Pace & Speed app.
 *
 * Given a finish time and a race distance, shows the time for every
 * kilometre or mile (even pacing), plus a "halfway" row for a marathon
 * and a "finish" row at the end.
 *
 * Usage (see index.html):
 *   const table = RaceSplits.mount(containerElement, {
 *     kmPerMile,        // number: kilometres in one mile
 *     marathonKm,       // number: marathon distance in km (enables the halfway row)
 *     formatDuration    // function(seconds) -> "h:mm:ss"
 *   });
 *   table.render(totalSeconds, distanceKm);   // call whenever the inputs change
 *
 * Every mounted table shares one km/mile choice, so changing it in one
 * tab also changes it in the other.
 */
const RaceSplits = (function () {
  'use strict';

  const FLOAT_TOLERANCE = 1e-9;      // guards against 10 miles / 1 mile = 9.999999999
  const MARATHON_TOLERANCE_KM = 0.001;
  const MAX_ROWS = 500;              // stops absurd custom distances freezing the page

  const instances = [];              // every mounted table, so they can stay in sync
  let selectedUnit = 'km';           // 'km' or 'mile', shared by all tables

  /**
   * Pure calculation: returns one row per split marker.
   * Each row: { label, splitSeconds, elapsedSeconds }
   *   label          - "1", "2", ..., "halfway" or "finish"
   *   splitSeconds   - time since the previous row
   *   elapsedSeconds - time since the start
   * Returns null when there would be too many rows to show.
   */
  function buildSplits(totalSeconds, distanceKm, unitKm, includeHalfway) {
    const wholeUnits = Math.floor(distanceKm / unitKm + FLOAT_TOLERANCE);
    if (wholeUnits > MAX_ROWS) return null;

    // Markers: 1, 2, ... for each complete km/mile
    const markers = [];
    for (let i = 1; i <= wholeUnits; i++) {
      markers.push({ position: i * unitKm, label: String(i) });
    }

    // The finish replaces the last marker if the race is an exact number of units
    const endsExactly = wholeUnits > 0 &&
      Math.abs(distanceKm - wholeUnits * unitKm) < FLOAT_TOLERANCE * unitKm;
    if (endsExactly) {
      markers[markers.length - 1].label = 'finish';
    } else {
      markers.push({ position: distanceKm, label: 'finish' });
    }

    if (includeHalfway) {
      markers.push({ position: distanceKm / 2, label: 'halfway' });
      markers.sort((a, b) => a.position - b.position);
    }

    // Convert positions to times, assuming an even pace throughout
    let previousElapsed = 0;
    return markers.map(marker => {
      const elapsedSeconds = totalSeconds * marker.position / distanceKm;
      const row = {
        label: marker.label,
        splitSeconds: elapsedSeconds - previousElapsed,
        elapsedSeconds: elapsedSeconds
      };
      previousElapsed = elapsedSeconds;
      return row;
    });
  }

  /** Mounts a splits table (heading, km/mile chips, table) inside `container`. */
  function mount(container, config) {
    container.innerHTML =
      '<div class="lbl">Race splits</div>' +
      '<div class="chips">' +
        '<button data-unit="km">Per km</button>' +
        '<button data-unit="mile">Per mile</button>' +
      '</div>' +
      '<div class="wrap"><table>' +
        '<thead><tr><th class="unit-head"></th><th>Split</th><th>Elapsed</th></tr></thead>' +
        '<tbody></tbody>' +
      '</table></div>';

    const chips = [...container.querySelectorAll('.chips button')];
    const unitHeading = container.querySelector('.unit-head');
    const tableBody = container.querySelector('tbody');
    let lastTotalSeconds = 0;
    let lastDistanceKm = 0;

    /** "m:ss" under an hour, otherwise "h:mm:ss". */
    function formatSplit(seconds) {
      const rounded = Math.round(seconds);
      if (rounded >= 3600) return config.formatDuration(rounded);
      return Math.floor(rounded / 60) + ':' + String(rounded % 60).padStart(2, '0');
    }

    function draw() {
      chips.forEach(chip =>
        chip.setAttribute('aria-pressed', chip.dataset.unit === selectedUnit)
      );
      unitHeading.textContent = selectedUnit === 'km' ? 'Km' : 'Mile';

      if (!(lastTotalSeconds > 0 && lastDistanceKm > 0)) {
        tableBody.innerHTML = '';
        return;
      }

      const unitKm = selectedUnit === 'km' ? 1 : config.kmPerMile;
      const isMarathon = Math.abs(lastDistanceKm - config.marathonKm) < MARATHON_TOLERANCE_KM;
      const rows = buildSplits(lastTotalSeconds, lastDistanceKm, unitKm, isMarathon);

      if (!rows) {
        tableBody.innerHTML = '<tr><td colspan="3">Too many splits to display</td></tr>';
        return;
      }
      tableBody.innerHTML = rows.map(row => {
        const isMilestone = row.label === 'halfway' || row.label === 'finish';
        return '<tr' + (isMilestone ? ' class="milestone"' : '') + '>' +
          '<td>' + row.label + '</td>' +
          '<td>' + formatSplit(row.splitSeconds) + '</td>' +
          '<td>' + config.formatDuration(row.elapsedSeconds) + '</td>' +
        '</tr>';
      }).join('');
    }

    // Changing the unit updates every mounted table
    chips.forEach(chip => {
      chip.onclick = () => {
        selectedUnit = chip.dataset.unit;
        instances.forEach(instance => instance.draw());
      };
    });

    const instance = {
      draw: draw,
      render: (totalSeconds, distanceKm) => {
        lastTotalSeconds = totalSeconds;
        lastDistanceKm = distanceKm;
        draw();
      }
    };
    instances.push(instance);
    draw();
    return instance;
  }

  return { mount: mount, buildSplits: buildSplits };
})();
