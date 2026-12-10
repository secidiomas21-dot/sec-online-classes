(() => {
  const catalog = window.SEC_CATALOG;
  const levels = catalog?.levels || {};
  const welcomeCatalog = window.SEC_WELCOME_CLASS || { levels: {} };
  const welcomeLevels = welcomeCatalog.levels || {};
  const listPage = document.querySelector('#teacher-list-page');
  const viewerPage = document.querySelector('#teacher-viewer-page');
  const sections = document.querySelector('#teacher-sections');
  const mediaStack = document.querySelector('#teacher-media-stack');
  const backButton = document.querySelector('#teacher-back');
  const hubBackButton = document.querySelector('#teacher-hub-back');
  const libraryBack = document.querySelector('#teacher-library-back');
  const intro = document.querySelector('#teacher-intro');
  const viewerDescription = document.querySelector('#teacher-viewer-description');
  let currentListParentHash = '#/';
  let currentViewerBackHash = '#/';

  const PDFJS_MODULE = 'https://cdn.jsdelivr.net/npm/pdfjs-dist@6.1.200/legacy/build/pdf.min.mjs';
  const PDFJS_WORKER = 'https://cdn.jsdelivr.net/npm/pdfjs-dist@6.1.200/legacy/build/pdf.worker.min.mjs';
  let pdfJsPromise = null;

  function applyThemeObject(level) {
    if (!level) return;
    document.documentElement.style.setProperty('--level', level.color || '#fbbf24');
    if (level.gradient?.[0]) document.documentElement.style.setProperty('--level-bg1', level.gradient[0]);
    if (level.gradient?.[1]) document.documentElement.style.setProperty('--level-bg2', level.gradient[1]);
  }

  function applyTheme(levelKey) {
    applyThemeObject(levels[levelKey]);
  }

  function show(page) {
    listPage.classList.toggle('active', page === 'list');
    viewerPage.classList.toggle('active', page === 'viewer');
    window.scrollTo(0, 0);
  }

  async function getPdfJs() {
    if (!pdfJsPromise) {
      pdfJsPromise = import(PDFJS_MODULE).then((pdfjsLib) => {
        pdfjsLib.GlobalWorkerOptions.workerSrc = PDFJS_WORKER;
        return pdfjsLib;
      });
    }
    return pdfJsPromise;
  }

  function cleanupPdfViewers() {
    document.querySelectorAll('.pdfjs-viewer').forEach((viewer) => {
      if (typeof viewer._cleanupPdf === 'function') viewer._cleanupPdf();
    });
  }

  async function mountPdfViewer(container, url, title) {
    container.innerHTML = '<div class="pdf-loading">Loading PDF…</div>';
    let observer = null;
    let loadingTask = null;
    let destroyed = false;

    container._cleanupPdf = () => {
      destroyed = true;
      if (observer) observer.disconnect();
      if (loadingTask && typeof loadingTask.destroy === 'function') loadingTask.destroy();
    };

    try {
      const pdfjsLib = await getPdfJs();
      if (destroyed) return;
      loadingTask = pdfjsLib.getDocument({ url });
      const pdf = await loadingTask.promise;
      if (destroyed) return;

      container.innerHTML = '';
      const summary = document.createElement('div');
      summary.className = 'pdf-summary';
      summary.textContent = `${pdf.numPages} page${pdf.numPages === 1 ? '' : 's'}`;
      container.appendChild(summary);

      const wrappers = [];
      for (let pageNumber = 1; pageNumber <= pdf.numPages; pageNumber += 1) {
        const wrapper = document.createElement('div');
        wrapper.className = 'pdf-page';
        wrapper.dataset.pageNumber = String(pageNumber);
        wrapper.innerHTML = `<div class="pdf-page-placeholder">Page ${pageNumber}</div>`;
        container.appendChild(wrapper);
        wrappers.push(wrapper);
      }

      const renderPage = async (wrapper) => {
        if (destroyed || wrapper.dataset.rendered === 'true' || wrapper.dataset.rendering === 'true') return;
        wrapper.dataset.rendering = 'true';
        try {
          const pageNumber = Number(wrapper.dataset.pageNumber);
          const page = await pdf.getPage(pageNumber);
          if (destroyed) return;
          const baseViewport = page.getViewport({ scale: 1 });
          const availableWidth = Math.max(260, Math.min(container.clientWidth - 20, 1080));
          const scale = availableWidth / baseViewport.width;
          const viewport = page.getViewport({ scale });
          const outputScale = Math.min(window.devicePixelRatio || 1, 2);
          const canvas = document.createElement('canvas');
          const context = canvas.getContext('2d', { alpha: false });
          canvas.className = 'pdf-canvas';
          canvas.setAttribute('aria-label', `${title}, page ${pageNumber}`);
          canvas.width = Math.floor(viewport.width * outputScale);
          canvas.height = Math.floor(viewport.height * outputScale);
          canvas.style.width = `${Math.floor(viewport.width)}px`;
          canvas.style.height = `${Math.floor(viewport.height)}px`;
          await page.render({
            canvasContext: context,
            viewport,
            transform: outputScale !== 1 ? [outputScale, 0, 0, outputScale, 0, 0] : null,
            background: '#ffffff'
          }).promise;
          if (destroyed) return;
          wrapper.innerHTML = '';
          wrapper.appendChild(canvas);
          wrapper.dataset.rendered = 'true';
        } catch (error) {
          wrapper.innerHTML = '<div class="pdf-page-error">Could not render this page.</div>';
          console.error('PDF page rendering failed:', error);
        } finally {
          wrapper.dataset.rendering = 'false';
        }
      };

      if ('IntersectionObserver' in window) {
        observer = new IntersectionObserver((entries) => {
          entries.forEach((entry) => {
            if (entry.isIntersecting) {
              renderPage(entry.target);
              observer.unobserve(entry.target);
            }
          });
        }, { rootMargin: '900px 0px' });
        wrappers.forEach((wrapper) => observer.observe(wrapper));
      } else {
        wrappers.forEach((wrapper) => renderPage(wrapper));
      }
      if (wrappers[0]) renderPage(wrappers[0]);
    } catch (error) {
      if (destroyed) return;
      console.error('PDF loading failed:', error);
      container.innerHTML = '<div class="pdf-error"><strong>Preview unavailable.</strong><span>Use the Open PDF button above.</span></div>';
    }
  }

  function createPdfCard(label, path, title) {
    const card = document.createElement('section');
    card.className = 'media-card teacher-media-card';
    card.innerHTML = `<h2>${label}</h2><div class="pdf-actions"><a class="primary-link" href="${path}" target="_blank" rel="noopener">Open PDF ↗</a></div>`;
    const viewer = document.createElement('div');
    viewer.className = 'pdfjs-viewer';
    viewer.setAttribute('aria-label', `${label}: ${title}`);
    card.appendChild(viewer);
    mountPdfViewer(viewer, path, `${label}: ${title}`);
    return card;
  }

  function createAudioCard(path) {
    const card = document.createElement('section');
    card.className = 'media-card teacher-media-card teacher-audio-card';
    card.innerHTML = `<h2>Audio</h2><audio class="audio-player" controls preload="metadata" src="${path}"></audio>`;
    return card;
  }

  function getListening(levelKey, id) {
    const items = levels[levelKey]?.categories?.listening?.items || [];
    return items.find((item) => String(item.id) === String(id) && item.hasTeacherGuide);
  }

  function teacherGuidePath(item) {
    const studentPdf = item.media.find((media) => media.type === 'pdf');
    if (!studentPdf) return null;
    return `${studentPdf.path.slice(0, studentPdf.path.lastIndexOf('/') + 1)}teacher-guide.pdf`;
  }

  function teacherItems(levelKey) {
    return (levels[levelKey]?.categories?.listening?.items || [])
      .filter((item) => item.available && item.hasTeacherGuide);
  }

  function setListNavigation(inSection, parentHash = '#/', parentLabel = '← Teacher Materials') {
    currentListParentHash = parentHash;
    if (libraryBack) libraryBack.hidden = inSection;
    if (hubBackButton) {
      hubBackButton.hidden = !inSection;
      hubBackButton.textContent = parentLabel;
    }
  }

  function makeHubCard({ title, subtitle, accent, route, kicker }) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'teacher-hub-card';
    button.style.setProperty('--teacher-accent', accent || '#fbbf24');
    button.innerHTML = `
      <span class="teacher-hub-kicker">${kicker}</span>
      <strong>${title}</strong>
      <span class="teacher-hub-subtitle">${subtitle}</span>
      <span class="teacher-hub-arrow">Open →</span>
    `;
    button.addEventListener('click', () => { location.hash = route; });
    return button;
  }

  function renderTeacherHub() {
    setListNavigation(false);
    document.querySelector('#teacher-list-page .page-title').textContent = 'Teacher Materials';
    if (intro) intro.textContent = 'Choose a section.';
    sections.innerHTML = '';
    const grid = document.createElement('div');
    grid.className = 'teacher-hub-grid';
    const intermediate = levels.intermediate;
    const advanced = levels.advanced;
    grid.appendChild(makeHubCard({ title: 'Welcome Class', subtitle: 'Welcome Class materials by level', accent: '#a3a3a3', route: '#/welcome-class', kicker: 'Teacher Resources' }));
    grid.appendChild(makeHubCard({ title: 'Listening Intermediate', subtitle: 'Audio, Listening PDF and Teacher’s Guide', accent: intermediate?.color, route: '#/intermediate', kicker: 'Intermediate' }));
    grid.appendChild(makeHubCard({ title: 'Listening Advanced', subtitle: 'Audio, Listening PDF and Teacher’s Guide', accent: advanced?.color, route: '#/advanced', kicker: 'Advanced' }));
    sections.appendChild(grid);
    show('list');
  }

  function renderListeningSection(levelKey) {
    const level = levels[levelKey];
    if (!level) { location.hash = '#/'; return; }
    setListNavigation(true, '#/', '← Teacher Materials');
    applyTheme(levelKey);
    document.querySelector('#teacher-list-page .page-title').textContent = levelKey === 'intermediate' ? 'Listening Intermediate' : 'Listening Advanced';
    if (intro) intro.textContent = 'Choose a listening to open the audio, Listening PDF and Teacher’s Guide together.';
    sections.innerHTML = '';
    const items = teacherItems(levelKey);
    const grid = document.createElement('div');
    grid.className = 'teacher-grid teacher-section-grid';
    items.forEach((item) => {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'teacher-link teacher-listening-card';
      button.style.setProperty('--teacher-level', level.color);
      button.innerHTML = `<span>Listening ${String(item.number).padStart(2, '0')}</span>${item.title}`;
      button.addEventListener('click', () => { location.hash = `#/${levelKey}/${item.id}`; });
      grid.appendChild(button);
    });
    if (items.length) sections.appendChild(grid);
    else sections.innerHTML = '<div class="empty-state">No teacher listening materials are available in this section yet.</div>';
    show('list');
  }

  function renderWelcomeClass() {
    setListNavigation(true, '#/', '← Teacher Materials');
    document.documentElement.style.setProperty('--level', '#a3a3a3');
    document.documentElement.style.setProperty('--level-bg1', '#27272a');
    document.documentElement.style.setProperty('--level-bg2', '#18181b');
    document.querySelector('#teacher-list-page .page-title').textContent = 'Welcome Class';
    if (intro) intro.textContent = 'Choose a level.';
    sections.innerHTML = '';
    const grid = document.createElement('div');
    grid.className = 'teacher-hub-grid';
    Object.entries(welcomeLevels).forEach(([levelKey, level]) => {
      const count = (level.items || []).filter((item) => item.available).length;
      grid.appendChild(makeHubCard({
        title: level.label,
        subtitle: `${count} Welcome Class material${count === 1 ? '' : 's'}`,
        accent: level.color,
        route: `#/welcome-class/${levelKey}`,
        kicker: 'Welcome Class'
      }));
    });
    if (grid.children.length) sections.appendChild(grid);
    else sections.innerHTML = '<div class="empty-state">No Welcome Class materials are available yet.</div>';
    show('list');
  }

  function renderWelcomeLevel(levelKey) {
    const level = welcomeLevels[levelKey];
    if (!level) { location.hash = '#/welcome-class'; return; }
    setListNavigation(true, '#/welcome-class', '← Welcome Class');
    applyThemeObject(level);
    document.querySelector('#teacher-list-page .page-title').textContent = `Welcome Class · ${level.label}`;
    if (intro) intro.textContent = 'Choose a material to open the audio and PDF together.';
    sections.innerHTML = '';
    const items = (level.items || []).filter((item) => item.available);
    const grid = document.createElement('div');
    grid.className = 'teacher-grid teacher-section-grid';
    items.forEach((item) => {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'teacher-link teacher-listening-card';
      button.style.setProperty('--teacher-level', level.color);
      button.innerHTML = `<span>Welcome Class ${String(item.number).padStart(2, '0')}</span>${item.title}`;
      button.addEventListener('click', () => { location.hash = `#/welcome-class/${levelKey}/${item.id}`; });
      grid.appendChild(button);
    });
    if (items.length) sections.appendChild(grid);
    else sections.innerHTML = '<div class="empty-state">No materials are available for this level yet.</div>';
    show('list');
  }

  function openTeacherItem(levelKey, id) {
    const level = levels[levelKey];
    const item = getListening(levelKey, id);
    if (!level || !item) { location.hash = '#/'; return; }
    currentViewerBackHash = `#/${levelKey}`;
    applyTheme(levelKey);
    cleanupPdfViewers();
    if (backButton) backButton.textContent = levelKey === 'intermediate' ? '← Listening Intermediate' : '← Listening Advanced';
    document.querySelector('#teacher-viewer-badge').textContent = `${level.label} · Listening ${String(item.number).padStart(2, '0')}`;
    document.querySelector('#teacher-viewer-title').textContent = item.title;
    if (viewerDescription) viewerDescription.textContent = 'Audio, Listening PDF and Teacher’s Guide';
    mediaStack.innerHTML = '';
    const studentPdf = item.media.find((media) => media.type === 'pdf');
    const audio = item.media.find((media) => media.type === 'audio');
    const guide = teacherGuidePath(item);
    if (audio) mediaStack.appendChild(createAudioCard(audio.path));
    if (studentPdf) mediaStack.appendChild(createPdfCard('Listening PDF', studentPdf.path, item.title));
    if (guide) mediaStack.appendChild(createPdfCard("Teacher's Guide", guide, item.title));
    show('viewer');
  }

  function openWelcomeItem(levelKey, id) {
    const level = welcomeLevels[levelKey];
    const item = (level?.items || []).find((entry) => String(entry.id) === String(id) && entry.available);
    if (!level || !item) { location.hash = '#/welcome-class'; return; }
    currentViewerBackHash = `#/welcome-class/${levelKey}`;
    applyThemeObject(level);
    cleanupPdfViewers();
    if (backButton) backButton.textContent = `← Welcome Class · ${level.label}`;
    document.querySelector('#teacher-viewer-badge').textContent = `Welcome Class · ${level.label} · ${String(item.number).padStart(2, '0')}`;
    document.querySelector('#teacher-viewer-title').textContent = item.title;
    if (viewerDescription) viewerDescription.textContent = 'Audio and Welcome Class PDF';
    mediaStack.innerHTML = '';
    const audio = item.media.find((media) => media.type === 'audio');
    const pdf = item.media.find((media) => media.type === 'pdf');
    if (audio) mediaStack.appendChild(createAudioCard(audio.path));
    if (pdf) mediaStack.appendChild(createPdfCard(pdf.label || 'Welcome Class PDF', pdf.path, item.title));
    show('viewer');
  }

  function route() {
    const parts = location.hash.replace(/^#\/?/, '').split('/').filter(Boolean);
    if (parts[0] === 'welcome-class' && parts.length >= 3) {
      openWelcomeItem(parts[1], parts[2]);
      return;
    }
    if (parts.length >= 2 && (parts[0] === 'intermediate' || parts[0] === 'advanced')) {
      openTeacherItem(parts[0], parts[1]);
      return;
    }
    cleanupPdfViewers();
    if (parts[0] === 'intermediate' || parts[0] === 'advanced') renderListeningSection(parts[0]);
    else if (parts[0] === 'welcome-class' && parts[1]) renderWelcomeLevel(parts[1]);
    else if (parts[0] === 'welcome-class') renderWelcomeClass();
    else {
      document.documentElement.style.setProperty('--level', '#a3a3a3');
      document.documentElement.style.setProperty('--level-bg1', '#27272a');
      document.documentElement.style.setProperty('--level-bg2', '#18181b');
      renderTeacherHub();
    }
  }

  backButton.addEventListener('click', () => { location.hash = currentViewerBackHash; });
  if (hubBackButton) hubBackButton.addEventListener('click', () => { location.hash = currentListParentHash; });
  window.addEventListener('hashchange', route);
  route();
})();
