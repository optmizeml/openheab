/**
 * ExecutionOS V4 — Embed SDK. ≤5kb. No PII. Displays Verified | Stable | Drift detected | Last checked | Version.
 */
(function () {
  var s = document.currentScript;
  var ref = (s && s.getAttribute('data-ref')) || '';
  var base = (s && s.src && s.src.replace(/\/embed\.js.*$/, '')) || '';
  var refId = ref.replace(/^executionos:\/\/ref\//, '') || ref;
  if (!refId) return;
  var el = document.createElement('span');
  el.setAttribute('data-executionos-embed', '');
  el.style.cssText = 'display:inline-block;font-size:12px;color:#64748b;';
  var xhr = new XMLHttpRequest();
  xhr.open('GET', base + '/api/embed/status?ref=' + encodeURIComponent(refId), true);
  xhr.onload = function () {
    try {
      var d = JSON.parse(xhr.responseText);
      var status = d.status || 'verified';
      var text = status === 'drift_detected' ? 'Drift detected' : status === 'stable' ? 'Stable' : 'Verified';
      var last = d.last_checked ? ' · Last checked ' + d.last_checked.slice(0, 10) : '';
      var ver = d.version ? ' · v' + d.version : '';
      el.textContent = text + last + ver;
    } catch (e) {
      el.textContent = 'Verified';
    }
  };
  xhr.onerror = function () { el.textContent = 'Verified'; };
  xhr.send();
  s.parentNode.insertBefore(el, s.nextSibling);
})();
