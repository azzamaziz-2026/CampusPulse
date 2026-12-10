/* Proximity canvas from the supplied Sign In and Welcome references. */
function startAuthGrid(isWelcome, signal) {
  var canvas = document.getElementById('plus-grid-canvas');
  if (canvas && canvas.getContext) {
    var ctx = canvas.getContext('2d');
    var spacing = isWelcome ? 22 : 38;
    var radius = isWelcome ? 145 : 155;
    var pointer = { x: -9999, y: -9999, active: false };
    var points = [];
    var width = 0;
    var height = 0;

    function buildGrid() {
      var rect = canvas.getBoundingClientRect();
      var dpr = Math.min(window.devicePixelRatio || 1, 2);
      width = rect.width;
      height = rect.height;
      canvas.width = Math.max(1, Math.floor(width * dpr));
      canvas.height = Math.max(1, Math.floor(height * dpr));
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      points = [];
      var cols = Math.ceil(width / spacing) + 1;
      var rows = Math.ceil(height / spacing) + 1;
      var offsetX = (width - (cols - 1) * spacing) / 2;
      var offsetY = (height - (rows - 1) * spacing) / 2;

      for (var r = 0; r < rows; r++) {
        for (var c = 0; c < cols; c++) {
          points.push({
            x: offsetX + c * spacing,
            y: offsetY + r * spacing,
            scale: 1,
            alpha: 0
          });
        }
      }
    }

    function draw() {
      ctx.clearRect(0, 0, width, height);
      var isDark = document.documentElement.classList.contains('dark');
      var baseR = isDark ? 200 : 24;
      var baseG = isDark ? 211 : 49;
      var baseB = isDark ? 236 : 120;
      var activeR = isDark ? 242 : 24;
      var activeG = isDark ? 197 : 49;
      var activeB = isDark ? 27 : 120;

      for (var i = 0; i < points.length; i++) {
        var p = points[i];
        var targetScale = 1;
        var targetGlow = 0;

        if (pointer.active) {
          var dx = p.x - pointer.x;
          var dy = p.y - pointer.y;
          var dist = Math.sqrt(dx * dx + dy * dy);
          if (dist < radius) {
            var t = 1 - dist / radius;
            var eased = t * t * (3 - 2 * t);
            targetScale = 1 + eased * 1.45;
            targetGlow = eased;
          }
        }

        p.scale += (targetScale - p.scale) * 0.16;
        p.alpha += (targetGlow - p.alpha) * 0.16;

        var arm = (isWelcome ? 3.2 : 4) * p.scale;
        var opacity = 0.16 + p.alpha * 0.72;
        var rCol = Math.round(baseR + (activeR - baseR) * p.alpha);
        var gCol = Math.round(baseG + (activeG - baseG) * p.alpha);
        var bCol = Math.round(baseB + (activeB - baseB) * p.alpha);

        ctx.strokeStyle = 'rgba(' + rCol + ',' + gCol + ',' + bCol + ',' + opacity.toFixed(3) + ')';
        ctx.lineWidth = 1.25 + p.alpha * 0.9;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(p.x - arm, p.y);
        ctx.lineTo(p.x + arm, p.y);
        ctx.moveTo(p.x, p.y - arm);
        ctx.lineTo(p.x, p.y + arm);
        ctx.stroke();
      }

      frame = window.requestAnimationFrame(draw);
    }

    window.addEventListener('mousemove', function (e) {
      var rect = canvas.getBoundingClientRect();
      pointer.x = e.clientX - rect.left;
      pointer.y = e.clientY - rect.top;
      pointer.active = true;
    }, { signal });

    window.addEventListener('mouseleave', function () {
      pointer.active = false;
    }, { signal });

    var frame;
    window.addEventListener('resize', buildGrid, { signal });
    signal.addEventListener('abort', function () { window.cancelAnimationFrame(frame); }, { once: true });
    buildGrid();
    frame = window.requestAnimationFrame(draw);
  }
}
