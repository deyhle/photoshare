(function () {
  var lightbox      = document.getElementById('lightbox');
  var strip         = document.getElementById('lb-strip');
  var lbPrevImg     = document.getElementById('lb-prev-img');
  var lbCurrImg     = document.getElementById('lb-curr-img');
  var lbNextImg     = document.getElementById('lb-next-img');
  var lbCounter     = document.getElementById('lb-counter');
  var lbDownload    = document.getElementById('lb-download');
  var lbClose       = document.getElementById('lb-close');
  var lbPrev        = document.getElementById('lb-prev');
  var lbNext        = document.getElementById('lb-next');
  var lbFooterPrev  = document.getElementById('lb-footer-prev');
  var lbFooterNext  = document.getElementById('lb-footer-next');

  var currentIndex = 0;
  var total        = IMAGES.length;
  var isOpen       = false;
  var isNavigating = false;

  // ── Strip positions (% of strip's own width = browser resolves precisely) ─────
  var POS_BASE = 'calc(-100% / 3)';   // current slide
  var POS_NEXT = 'calc(-200% / 3)';   // next slide
  var POS_PREV = '0%';                // prev slide

  // ── Zoom state (applied to lbCurrImg only) ────────────────────────────────────
  var scale = 1;
  var imgTx = 0;
  var imgTy = 0;

  // ── Strip helpers ─────────────────────────────────────────────────────────────
  // dragPx: touch delta in px added on top of a %-based base position
  var dragPx = 0;

  function setStrip(pos, deltaPx, easing) {
    dragPx = deltaPx || 0;
    strip.style.transition = easing || 'none';
    strip.style.transform  = dragPx
      ? 'translateX(calc(' + pos + ' + ' + dragPx + 'px))'
      : 'translateX(' + pos + ')';
  }

  function setImg() {
    lbCurrImg.style.transform = 'translate(' + imgTx + 'px,' + imgTy + 'px) scale(' + scale + ')';
  }

  function resetImg() {
    scale = 1; imgTx = 0; imgTy = 0;
    lbCurrImg.style.transition = '';
    lbCurrImg.style.transform  = '';
    lbCurrImg.style.opacity    = '1';
    lightbox.style.transition  = '';
    lightbox.style.background  = '';
  }

  // ── Content ───────────────────────────────────────────────────────────────────
  function loadSlides() {
    var pi = ((currentIndex - 1) % total + total) % total;
    var ni = (currentIndex + 1) % total;
    lbPrevImg.src = 'previews/' + IMAGES[pi] + '.webp';
    lbCurrImg.src = 'previews/' + IMAGES[currentIndex] + '.webp';
    lbNextImg.src = 'previews/' + IMAGES[ni] + '.webp';
    lbCounter.textContent = (currentIndex + 1) + ' / ' + total;
    lbDownload.href = 'originals/' + IMAGES[currentIndex] + '.jpg';
    lbDownload.setAttribute('download', IMAGES[currentIndex] + '.jpg');
  }

  // ── Open / close ──────────────────────────────────────────────────────────────
  function openLightbox(index) {
    currentIndex = index;
    isNavigating = false;
    resetImg();
    setStrip(POS_BASE);
    loadSlides();
    lightbox.hidden = false;
    isOpen = true;
    document.body.style.overflow = 'hidden';
  }

  function closeLightbox() {
    lightbox.hidden = true;
    isOpen = false;
    document.body.style.overflow = '';
    resetImg();
    setStrip(POS_BASE);
    lbPrevImg.src = lbCurrImg.src = lbNextImg.src = '';
  }

  // ── Navigate ──────────────────────────────────────────────────────────────────
  function goTo(delta) {
    if (isNavigating) return;
    isNavigating = true;
    var targetPos = delta > 0 ? POS_NEXT : POS_PREV;
    setStrip(targetPos, 0, 'transform 0.3s cubic-bezier(0.25, 0.46, 0.45, 0.94)');
    setTimeout(function () {
      currentIndex = ((currentIndex + delta) % total + total) % total;
      resetImg();
      // Invisible snap back to centre, then swap content
      strip.style.transition = 'none';
      strip.style.transform  = 'translateX(' + POS_BASE + ')';
      dragPx = 0;
      strip.offsetWidth; // force reflow
      strip.style.transition = '';
      loadSlides();
      isNavigating = false;
    }, 300);
  }

  // ── Touch handling ────────────────────────────────────────────────────────────
  var t1Start   = null;
  var t2Start   = null;
  var txAtStart = 0;
  var tyAtStart = 0;
  var scaleAt   = 1;
  var distAt    = 0;
  var gesture   = null;
  var t0        = 0;
  var tapTimer  = null;

  function pdist(a, b) {
    var dx = b.x - a.x, dy = b.y - a.y;
    return Math.sqrt(dx * dx + dy * dy);
  }

  lightbox.addEventListener('touchstart', function (e) {
    if (!isOpen) return;

    if (e.touches.length === 1) {
      var t = e.touches[0];
      t1Start   = { x: t.clientX, y: t.clientY };
      t2Start   = null;
      txAtStart = scale > 1 ? imgTx : 0;
      tyAtStart = imgTy;
      scaleAt   = scale;
      gesture   = null;
      t0        = Date.now();

      // Double-tap zoom
      if (tapTimer) {
        clearTimeout(tapTimer);
        tapTimer = null;
        e.preventDefault();
        t1Start = null;
        lbCurrImg.style.transition = 'transform 0.22s ease';
        scale = scale > 1 ? 1 : 2.5;
        imgTx = 0; imgTy = 0;
        setImg();
        setTimeout(function () { lbCurrImg.style.transition = ''; }, 220);
        return;
      }
      tapTimer = setTimeout(function () { tapTimer = null; }, 280);

    } else if (e.touches.length === 2) {
      var a = e.touches[0], b = e.touches[1];
      t1Start   = { x: a.clientX, y: a.clientY };
      t2Start   = { x: b.clientX, y: b.clientY };
      txAtStart = imgTx;
      tyAtStart = imgTy;
      scaleAt   = scale;
      distAt    = pdist(t1Start, t2Start);
      gesture   = 'pinch';
      e.preventDefault();
    }
  }, { passive: false });

  lightbox.addEventListener('touchmove', function (e) {
    if (!isOpen || !t1Start) return;
    e.preventDefault();

    // Pinch
    if (e.touches.length === 2 && t2Start) {
      var a = e.touches[0], b = e.touches[1];
      var c1 = { x: a.clientX, y: a.clientY };
      var c2 = { x: b.clientX, y: b.clientY };
      scale = Math.max(1, Math.min(5, scaleAt * (pdist(c1, c2) / distAt)));
      var midStart = { x: (t1Start.x + t2Start.x) / 2, y: (t1Start.y + t2Start.y) / 2 };
      imgTx = txAtStart + (c1.x + c2.x) / 2 - midStart.x;
      imgTy = tyAtStart + (c1.y + c2.y) / 2 - midStart.y;
      setImg();
      return;
    }

    if (e.touches.length !== 1) return;
    var t  = e.touches[0];
    var dx = t.clientX - t1Start.x;
    var dy = t.clientY - t1Start.y;

    // Pan when zoomed
    if (scale > 1) {
      gesture = 'pan';
      imgTx = txAtStart + dx;
      imgTy = tyAtStart + dy;
      setImg();
      return;
    }

    if (!gesture && (Math.abs(dx) > 8 || Math.abs(dy) > 8)) {
      gesture = Math.abs(dx) >= Math.abs(dy) ? 'h' : 'v';
    }

    if (gesture === 'h') {
      setStrip(POS_BASE, dx);
    } else if (gesture === 'v') {
      imgTy = dy;
      var p = Math.abs(dy) / 280;
      lbCurrImg.style.opacity   = String(Math.max(0.25, 1 - p));
      lightbox.style.background = 'rgba(5,5,10,' + Math.max(0.05, 0.97 - p) + ')';
      setImg();
    }
  }, { passive: false });

  lightbox.addEventListener('touchend', function (e) {
    if (!isOpen) return;

    // One finger up during pinch → continue as pan
    if (e.touches.length === 1 && gesture === 'pinch') {
      var r = e.touches[0];
      t1Start   = { x: r.clientX, y: r.clientY };
      t2Start   = null;
      txAtStart = imgTx;
      tyAtStart = imgTy;
      scaleAt   = scale;
      gesture   = null;
      return;
    }
    if (e.touches.length > 0) return;

    var elapsed = Math.max(1, Date.now() - t0);

    if (gesture === 'h') {
      var vel = Math.abs(dragPx) / elapsed;
      if      (dragPx < -40 || (vel > 0.35 && dragPx < 0)) goTo(1);
      else if (dragPx >  40 || (vel > 0.35 && dragPx > 0)) goTo(-1);
      else setStrip(POS_BASE, 0, 'transform 0.28s cubic-bezier(0.25, 0.46, 0.45, 0.94)');

    } else if (gesture === 'v') {
      var dy  = imgTy;
      var vel = Math.abs(dy) / elapsed;
      if (Math.abs(dy) > 90 || vel > 0.5) {
        var dir = dy >= 0 ? 1 : -1;
        lbCurrImg.style.transition = 'transform 0.2s ease, opacity 0.2s ease';
        lightbox.style.transition  = 'background 0.2s ease';
        imgTy = dir * window.innerHeight * 0.55;
        lbCurrImg.style.opacity   = '0';
        lightbox.style.background = 'rgba(5,5,10,0)';
        setImg();
        setTimeout(closeLightbox, 200);
      } else {
        lbCurrImg.style.transition = 'transform 0.25s ease, opacity 0.25s ease';
        lightbox.style.transition  = 'background 0.25s ease';
        imgTy = 0;
        lbCurrImg.style.opacity   = '1';
        lightbox.style.background = '';
        setImg();
        setTimeout(function () {
          lbCurrImg.style.transition = '';
          lightbox.style.transition  = '';
        }, 250);
      }

    } else if (gesture === 'pinch' && scale < 1.05) {
      lbCurrImg.style.transition = 'transform 0.22s ease';
      scale = 1; imgTx = 0; imgTy = 0;
      setImg();
      setTimeout(function () { lbCurrImg.style.transition = ''; }, 220);
    }

    gesture = null;
    t1Start = null;
    t2Start = null;
  }, { passive: true });

  // ── Mouse drag (desktop) ──────────────────────────────────────────────────────
  var mStartX = null;
  var mT0     = 0;
  var mMoved  = false;

  lbCurrImg.addEventListener('mousedown', function (e) {
    if (scale > 1 || e.button !== 0) return;
    mStartX = e.clientX;
    mT0     = Date.now();
    mMoved  = false;
    e.preventDefault();
  });

  document.addEventListener('mousemove', function (e) {
    if (mStartX === null || !isOpen) return;
    var dx = e.clientX - mStartX;
    if (Math.abs(dx) > 5) mMoved = true;
    setStrip(POS_BASE, dx);
  });

  document.addEventListener('mouseup', function (e) {
    if (mStartX === null || !isOpen) return;
    var dx      = e.clientX - mStartX;
    var elapsed = Math.max(1, Date.now() - mT0);
    var vel     = Math.abs(dx) / elapsed;
    mStartX = null;
    if (!mMoved) { setStrip(POS_BASE, 0); return; }
    if      (dx < -40 || (vel > 0.35 && dx < 0)) goTo(1);
    else if (dx >  40 || (vel > 0.35 && dx > 0)) goTo(-1);
    else setStrip(POS_BASE, 0, 'transform 0.28s cubic-bezier(0.25, 0.46, 0.45, 0.94)');
  });

  // ── Buttons & keyboard ────────────────────────────────────────────────────────
  document.getElementById('gallery').addEventListener('click', function (e) {
    var item = e.target.closest('.photo-item');
    if (item) openLightbox(parseInt(item.dataset.index, 10));
  });

  lbClose.addEventListener('click', closeLightbox);
  lbPrev.addEventListener('click',       function () { goTo(-1); });
  lbNext.addEventListener('click',       function () { goTo(1);  });
  lbFooterPrev.addEventListener('click', function () { goTo(-1); });
  lbFooterNext.addEventListener('click', function () { goTo(1);  });

  lightbox.addEventListener('click', function (e) {
    if (e.target === lightbox) closeLightbox();
  });

  document.addEventListener('keydown', function (e) {
    if (!isOpen) return;
    if (e.key === 'Escape')     closeLightbox();
    if (e.key === 'ArrowLeft')  goTo(-1);
    if (e.key === 'ArrowRight') goTo(1);
  });
})();
