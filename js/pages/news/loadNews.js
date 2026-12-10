document.addEventListener('DOMContentLoaded', initializeNews);

async function initializeNews() {
  const featuredContainer = document.getElementById('featured-news-container');
  const newsContainer = document.getElementById('news-container');
  const modal = document.getElementById('update-modal');
  const modalContent = document.getElementById('update-modal-content');
  const modalClose = document.getElementById('update-modal-close');
  let scrollLockY = 0;
  let closeTimer = null;
  let previousFocus = null;

  try {
    const gamesData = await fetchJson('json/games.json');
    const articles = createGameArticles(gamesData.projects || {})
      .filter(article => Number.isFinite(article.timestamp))
      .sort((a, b) => b.timestamp - a.timestamp);

    if (articles.length === 0) {
      featuredContainer.textContent = 'Пока нет новостей.';
      return;
    }

    featuredContainer.appendChild(createFeaturedCard(articles[0]));
    articles.slice(1).forEach(article => newsContainer.appendChild(createNewsCard(article)));
  } catch (error) {
    console.error('Ошибка загрузки новостей:', error);
    featuredContainer.textContent = 'Не удалось загрузить новости. Попробуйте обновить страницу.';
  }

  function createFeaturedCard(article) {
    return createActionCard(article, true);
  }

  function createNewsCard(article) {
    return createActionCard(article, false);
  }

  function createActionCard(article, isFeatured) {
    const card = document.createElement('article');
    card.className = `last-action-wrapper news-action-card${isFeatured ? ' news-featured-card' : ''}`;
    card.tabIndex = 0;
    card.setAttribute('role', 'button');
    card.setAttribute('aria-label', `Открыть новость: ${article.title}`);

    if (isFeatured) {
      const badge = document.createElement('div');
      badge.className = 'action-badge';
      badge.textContent = 'последнее';
      card.appendChild(badge);
    }

    const cover = document.createElement('div');
    cover.className = 'action-cover';
    const image = document.createElement('img');
    setImageSource(image, article.image);
    image.alt = article.title;
    image.loading = isFeatured ? 'eager' : 'lazy';
    cover.appendChild(image);

    const info = document.createElement('div');
    info.className = 'action-info';

    const meta = document.createElement('div');
    meta.className = 'action-meta';
    const source = document.createElement('span');
    source.className = 'action-game-name';
    source.textContent = article.gameName;
    meta.appendChild(source);

    const title = document.createElement('h2');
    title.className = 'action-title';
    title.textContent = article.title;

    const date = document.createElement('div');
    date.className = 'action-date';
    date.textContent = formatDate(article.timestamp);

    const actions = document.createElement('div');
    actions.className = 'action-actions';
    const button = document.createElement('span');
    button.className = 'btn action-button';
    const buttonText = document.createElement('span');
    buttonText.textContent = 'К игре';
    const arrow = document.createElement('i');
    arrow.className = 'fas fa-arrow-right';
    arrow.setAttribute('aria-hidden', 'true');
    button.append(buttonText, arrow);
    actions.appendChild(button);
    info.append(meta, title, date, actions);
    card.append(cover, info);
    attachOpenHandlers(card, article);
    return card;
  }

  function attachOpenHandlers(card, article) {
    card.addEventListener('click', event => {
      if (event.target instanceof Element && event.target.closest('a')) return;
      openArticle(article, card);
    });
    card.addEventListener('keydown', event => {
      if (event.target instanceof Element && event.target.closest('a')) return;
      if (event.key === 'Enter' || event.key === ' ') {
        event.preventDefault();
        openArticle(article, card);
      }
    });
  }

  function openArticle(article, trigger) {
    if (closeTimer) {
      clearTimeout(closeTimer);
      closeTimer = null;
    }
    previousFocus = trigger;
    modalContent.replaceChildren();
    const cover = document.createElement('div');
    cover.className = 'update-modal-cover';
    const coverImage = document.createElement('img');
    coverImage.className = 'update-modal-image';
    coverImage.alt = '';
    coverImage.setAttribute('aria-hidden', 'true');
    setImageSource(coverImage, article.image);
    cover.appendChild(coverImage);

    const overlay = document.createElement('div');
    overlay.className = 'update-modal-title-overlay';
    const title = document.createElement('h2');
    title.className = 'update-modal-title';
    title.id = 'update-modal-title';
    title.textContent = article.title;
    const source = document.createElement('div');
    source.className = 'update-modal-source';
    source.textContent = article.source;
    const date = document.createElement('div');
    date.className = 'update-modal-date';
    date.textContent = formatDate(article.timestamp);
    overlay.append(title, source, date);
    cover.appendChild(overlay);
    modalContent.appendChild(cover);

    renderArticleBody(article);

    scrollLockY = window.scrollY || window.pageYOffset;
    document.body.style.position = 'fixed';
    document.body.style.top = `-${scrollLockY}px`;
    document.body.style.left = '0';
    document.body.style.right = '0';
    document.body.style.width = '100%';
    modal.style.display = 'flex';
    modal.setAttribute('aria-hidden', 'false');
    modal.classList.remove('closing');
    modal.classList.add('opening');
    modalClose.focus();
  }

  function renderArticleBody(article) {
    renderGameBlocks(article.blocks, article.gameId);
  }

  function parseTelegramBlocks(contentHtml, cover) {
    const template = document.createElement('template');
    template.innerHTML = contentHtml;

    const blocks = [];
    Array.from(template.content.childNodes).forEach(node => appendTelegramBlock(node, blocks));
    return normalizeTelegramBlocks(blocks, cover);
  }

  function appendTelegramBlock(node, blocks, insideQuote = false) {
    if (node.nodeType === Node.TEXT_NODE) {
      appendTelegramText(blocks, escapeText(node.textContent || ''));
      return;
    }
    if (node.nodeType !== Node.ELEMENT_NODE) return;

    if (node.tagName === 'IMG') {
      appendTelegramGallery(node, blocks);
      return;
    }

    if (node.tagName === 'P' && node.querySelector('img')) {
      appendTelegramGallery(node, blocks);
      const textParagraph = node.cloneNode(true);
      textParagraph.querySelectorAll('img').forEach(image => image.remove());
      if (textParagraph.textContent.trim()) appendTelegramBlock(textParagraph, blocks, insideQuote);
      return;
    }

    if (node.tagName === 'UL' || node.tagName === 'OL') {
      blocks.push({
        type: 'list',
        ordered: node.tagName === 'OL',
        content: Array.from(node.children)
          .filter(item => item.tagName === 'LI')
          .map(item => item.textContent.trim()),
        htmlItems: Array.from(node.children)
          .filter(item => item.tagName === 'LI')
          .map(item => item.innerHTML)
      });
      return;
    }

    if (node.tagName === 'BLOCKQUOTE') {
      const hasLists = node.querySelector('ul, ol');
      const paragraphs = Array.from(node.children).filter(child => child.tagName === 'P');
      if (!hasLists && paragraphs.length > 0) {
        paragraphs.forEach(paragraph => appendTelegramBlock(paragraph, blocks, true));
        return;
      }

      if (!hasLists) {
        appendTelegramText(blocks, node.innerHTML);
        return;
      }

      let inlineNodes = [];
      let firstBlock = true;
      const flushInlineNodes = () => {
        if (inlineNodes.length === 0) return;
        const htmlContent = inlineNodes.map(getTelegramNodeHtml).join('');
        const parsed = document.createElement('template');
        parsed.innerHTML = htmlContent;
        const text = parsed.content.textContent.trim();
        if (text) {
          const type = getTelegramHeadingType(parsed.content, true) ||
            (firstBlock && text.length <= 80 ? 'lable' : 'text');
          appendTelegramContentBlock(blocks, type, htmlContent);
          firstBlock = false;
        }
        inlineNodes = [];
      };

      Array.from(node.childNodes).forEach(child => {
        if (child.nodeType === Node.ELEMENT_NODE && ['UL', 'OL'].includes(child.tagName)) {
          flushInlineNodes();
          appendTelegramBlock(child, blocks, true);
          firstBlock = false;
        } else if (child.nodeType === Node.ELEMENT_NODE && child.tagName === 'BLOCKQUOTE') {
          flushInlineNodes();
          appendTelegramBlock(child, blocks, true);
          firstBlock = false;
        } else {
          inlineNodes.push(child);
        }
      });
      flushInlineNodes();
      return;
    }

    if (/^H[1-6]$/.test(node.tagName)) {
      appendTelegramContentBlock(blocks, 'title', node.innerHTML);
      return;
    }

    if (node.tagName === 'P') {
      splitTelegramParagraph(node).forEach(fragment => {
        const paragraph = document.createElement('p');
        paragraph.appendChild(fragment);
        appendTelegramContentBlock(
          blocks,
          getTelegramHeadingType(paragraph, insideQuote) || 'text',
          paragraph.innerHTML
        );
      });
      return;
    }

    appendTelegramText(blocks, getTelegramNodeHtml(node));
  }

  function splitTelegramParagraph(paragraph) {
    const lines = [document.createDocumentFragment()];
    let activeFragment = lines[0];
    let activeSources = [];
    let activeClones = [];

    const ensureActivePath = () => {
      for (let index = activeClones.length; index < activeSources.length; index++) {
        const clone = activeSources[index].cloneNode(false);
        const parent = activeClones[index - 1] || activeFragment;
        parent.appendChild(clone);
        activeClones.push(clone);
      }
    };

    const nextLine = () => {
      activeFragment = document.createDocumentFragment();
      lines.push(activeFragment);
      activeClones = [];
    };

    const appendText = value => {
      value.split(/(\r?\n)/).forEach(part => {
        if (/^\r?\n$/.test(part)) {
          nextLine();
          return;
        }
        if (!part) return;
        ensureActivePath();
        const parent = activeClones[activeClones.length - 1] || activeFragment;
        parent.appendChild(document.createTextNode(part));
      });
    };

    const visit = node => {
      if (node.nodeType === Node.TEXT_NODE) {
        appendText(node.textContent || '');
        return;
      }
      if (node.nodeType !== Node.ELEMENT_NODE) return;
      if (node.tagName === 'BR') {
        nextLine();
        return;
      }

      activeSources.push(node);
      ensureActivePath();
      Array.from(node.childNodes).forEach(visit);
      activeSources.pop();
      activeClones.length = activeSources.length;
    };

    Array.from(paragraph.childNodes).forEach(visit);
    return lines.filter(line => line.textContent.trim());
  }

  function appendTelegramGallery(node, blocks) {
    const images = node.tagName === 'IMG'
      ? [node]
      : Array.from(node.querySelectorAll('img'));
    const urls = images
      .map(image => getSafeMediaUrl(image.getAttribute('src')))
      .filter(Boolean);
    if (urls.length === 0) return;

    blocks.push({ type: 'imgs', content: urls, mediaUrls: true });
  }

  function appendTelegramText(blocks, htmlContent) {
    appendTelegramContentBlock(blocks, 'text', htmlContent);
  }

  function appendTelegramContentBlock(blocks, type, htmlContent) {
    htmlContent = htmlContent.replace(/(?:<br\s*\/?>\s*){2,}/gi, '<br>');
    const template = document.createElement('template');
    template.innerHTML = htmlContent;
    const content = template.content.textContent.trim();
    if (!content) return;

    const block = { type, content, htmlContent };
    const previous = blocks[blocks.length - 1];
    if (type === 'text' && previous?.type === 'text') {
      previous.content = `${previous.content} ${content}`.replace(/\s+/g, ' ').trim();
      previous.htmlContent += `<br>${htmlContent}`;
      return;
    }
    blocks.push(block);
  }

  function normalizeTelegramBlocks(blocks, cover) {
    const contentBlocks = [];
    const galleryImages = [];

    blocks.forEach(block => {
      if (block.type === 'imgs') {
        galleryImages.push(...block.content);
      } else if (block.type === 'text' && contentBlocks[contentBlocks.length - 1]?.type === 'text') {
        const previous = contentBlocks[contentBlocks.length - 1];
        previous.content = `${previous.content} ${block.content}`.replace(/\s+/g, ' ').trim();
        previous.htmlContent += `<br>${block.htmlContent}`;
      } else {
        contentBlocks.push(block);
      }
    });

    const uniqueImages = galleryImages.filter((image, index, list) => list.indexOf(image) === index);
    if (uniqueImages.length === 1 && uniqueImages[0] === cover) return contentBlocks;
    if (uniqueImages.length > 0) {
      contentBlocks.push({ type: 'imgs', content: uniqueImages, mediaUrls: true });
    }
    return contentBlocks;
  }

  function getTelegramHeadingType(element, insideQuote = false) {
    const text = (element.textContent || '').trim();
    const content = Array.from(element.childNodes).filter(node =>
      node.nodeType !== Node.TEXT_NODE
        ? node.tagName !== 'BR' && node.textContent.trim()
        : node.textContent.trim()
    );
    const boldOnly = content.length > 0 &&
      content.every(node => isEmphasizedTelegramContent(node)) &&
      content.some(node => containsTelegramEmphasis(node));

    if (boldOnly && text.length <= 80 && !/[.!?]$/.test(text)) {
      return /[:：]$/.test(text) ? 'lable' : 'title';
    }
    if (insideQuote && text.length <= 80 && /[:：]$/.test(text)) return 'lable';
    return null;
  }

  function isEmphasizedTelegramContent(node, emphasized = false) {
    if (node.nodeType === Node.TEXT_NODE) return !node.textContent.trim() || emphasized;
    if (node.nodeType !== Node.ELEMENT_NODE) return true;
    if (node.tagName === 'BR') return true;

    const isEmphasized = emphasized || ['B', 'STRONG', 'U'].includes(node.tagName);
    return Array.from(node.childNodes).every(child =>
      isEmphasizedTelegramContent(child, isEmphasized)
    );
  }

  function containsTelegramEmphasis(node) {
    if (node.nodeType !== Node.ELEMENT_NODE) return false;
    if (['B', 'STRONG', 'U'].includes(node.tagName)) return true;
    return Array.from(node.childNodes).some(containsTelegramEmphasis);
  }

  function getTelegramNodeHtml(node) {
    if (node.nodeType !== Node.TEXT_NODE) return node.outerHTML || '';
    return escapeText(node.textContent || '');
  }

  function escapeText(value) {
    const element = document.createElement('span');
    element.textContent = value;
    return element.innerHTML;
  }

  function renderGameBlocks(blocks, gameId = null) {
    blocks.forEach(block => {
      if (!block || typeof block !== 'object') return;

      const wrapper = document.createElement('div');
      wrapper.className = `update-block update-${block.type}`;

      if (block.type === 'imgs' && Array.isArray(block.content)) {
        const images = block.mediaUrls
          ? block.content
          : block.content.map(file => `assets/pages/games/${gameId}/imgs/screens/${file}`);
        renderImageGallery(images, articleTitleFromModal());
        return;
      }

      if (block.type === 'list' && (Array.isArray(block.content) || Array.isArray(block.htmlItems))) {
        const list = document.createElement(block.ordered ? 'ol' : 'ul');
        const items = block.htmlItems || block.content;
        items.forEach(item => {
          const listItem = document.createElement('li');
          if (Array.isArray(block.htmlItems)) listItem.innerHTML = item;
          else appendFormattedText(listItem, String(item));
          list.appendChild(listItem);
        });
        wrapper.appendChild(list);
      } else if (['text', 'lable', 'title'].includes(block.type) &&
          (typeof block.content === 'string' || typeof block.htmlContent === 'string')) {
        const element = document.createElement(block.type === 'text' ? 'p' : block.type === 'title' ? 'h2' : 'h4');
        if (typeof block.htmlContent === 'string') element.innerHTML = block.htmlContent;
        else if (block.type === 'text') appendFormattedText(element, block.content);
        else element.textContent = block.content;
        wrapper.appendChild(element);
      } else {
        return;
      }

      modalContent.appendChild(wrapper);
    });
  }

  function articleTitleFromModal() {
    return modalContent.querySelector('.update-modal-title')?.textContent || 'Изображение новости';
  }

  function renderImageGallery(images, title) {
    const safeImages = images.map(getSafeMediaUrl).filter(Boolean);
    if (safeImages.length === 0) return;

    const block = document.createElement('div');
    block.className = 'update-block update-imgs';
    const gallery = document.createElement('div');
    gallery.className = 'update-gallery';
    const slider = document.createElement('div');
    slider.className = 'update-gallery-slider';
    const item = document.createElement('div');
    item.className = 'gallery-item current-item';
    const image = document.createElement('img');
    image.alt = `${title} — изображение 1`;
    setImageSource(image, safeImages[0]);
    item.appendChild(image);
    slider.appendChild(item);

    const previous = document.createElement('button');
    previous.className = 'gallery-nav prev-gallery';
    previous.type = 'button';
    previous.setAttribute('aria-label', 'Предыдущее изображение');
    previous.innerHTML = '<i class="fa-solid fa-caret-left" aria-hidden="true"></i>';

    const next = document.createElement('button');
    next.className = 'gallery-nav next-gallery';
    next.type = 'button';
    next.setAttribute('aria-label', 'Следующее изображение');
    next.innerHTML = '<i class="fa-solid fa-caret-right" aria-hidden="true"></i>';

    let currentIndex = 0;
    let animationTimer = null;
    const showImage = direction => {
      if (safeImages.length < 2) return;
      currentIndex = (currentIndex + direction + safeImages.length) % safeImages.length;
      slider.classList.add('animating');
      if (animationTimer) clearTimeout(animationTimer);
      animationTimer = setTimeout(() => {
        setImageSource(image, safeImages[currentIndex]);
        image.alt = `${title} — изображение ${currentIndex + 1}`;
        slider.classList.remove('animating');
      }, 150);
    };
    previous.addEventListener('click', () => showImage(-1));
    next.addEventListener('click', () => showImage(1));
    if (safeImages.length < 2) {
      previous.hidden = true;
      next.hidden = true;
    }

    gallery.append(slider, previous, next);
    block.appendChild(gallery);
    modalContent.appendChild(block);
  }

  function appendFormattedText(element, value) {
    const pattern = /\*\*!\[([^\],]+),\s*(https?:\/\/[^\s\]]+)\]\*\*|!\[([^\],]+),\s*(https?:\/\/[^\s\]]+)\]|\*\*([\s\S]+?)\*\*|\*([^*\n]+)\*|(https?:\/\/[^\s]+)/g;
    let cursor = 0;
    let match;

    while ((match = pattern.exec(value)) !== null) {
      element.appendChild(document.createTextNode(value.slice(cursor, match.index)));
      if (match[1]) {
        appendLinkOrText(element, match[2], match[1]);
      } else if (match[3]) {
        appendLinkOrText(element, match[4], match[3]);
      } else if (match[5]) {
        const strong = document.createElement('strong');
        strong.textContent = match[5];
        element.appendChild(strong);
      } else if (match[6]) {
        const emphasis = document.createElement('em');
        emphasis.textContent = match[6];
        element.appendChild(emphasis);
      } else {
        appendLinkOrText(element, match[7], match[7]);
      }
      cursor = pattern.lastIndex;
    }
    element.appendChild(document.createTextNode(value.slice(cursor)));
  }

  function appendLinkOrText(element, urlValue, label) {
    const url = getSafeLinkUrl(urlValue);
    if (!url) {
      element.appendChild(document.createTextNode(label));
      return;
    }
    const link = document.createElement('a');
    link.href = url;
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
    link.textContent = label;
    element.appendChild(link);
  }

  function closeModal() {
    if (!modal.classList.contains('opening')) return;
    modal.classList.remove('opening');
    modal.classList.add('closing');
    closeTimer = setTimeout(() => {
      modal.style.display = 'none';
      modal.setAttribute('aria-hidden', 'true');
      modal.classList.remove('closing');
      document.body.style.position = '';
      document.body.style.top = '';
      document.body.style.left = '';
      document.body.style.right = '';
      document.body.style.width = '';
      window.scrollTo(0, scrollLockY);
      modalContent.querySelectorAll('video').forEach(video => video.pause());
      if (previousFocus && document.contains(previousFocus)) previousFocus.focus();
      closeTimer = null;
    }, 300);
  }

  modalClose.addEventListener('click', closeModal);
  modal.addEventListener('click', event => {
    if (event.target === modal) closeModal();
  });
  document.addEventListener('keydown', event => {
    if (event.key === 'Escape' && modal.classList.contains('opening')) closeModal();
  });
}

async function fetchJson(url) {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`Не удалось загрузить ${url}: ${response.status}`);
  return response.json();
}

function createGameArticles(projects) {
  return Object.entries(projects).flatMap(([gameId, game]) => {
    if (!game.visible || !Array.isArray(game.activities)) return [];

    return game.activities.map((activity, index) => {
      const blocks = Array.isArray(activity.blocks) ? activity.blocks : [];
      const images = blocks
        .filter(block => block.type === 'imgs' && Array.isArray(block.content))
        .flatMap(block => block.content.map(file => `assets/pages/games/${gameId}/imgs/screens/${file}`));
      const image = activity.cover
        ? `assets/pages/games/${gameId}/imgs/${activity.cover}`
        : images[0] || 'assets/images/default_cover.png';

      return {
        type: 'game',
        id: `game-${gameId}-${index}`,
        isFeature: Boolean(activity.isFeature),
        gameId,
        gameName: game.name || gameId,
        source: `Игра · ${game.name || gameId}`,
        title: activity.title || game.name || 'Обновление игры',
        preview: getGamePreview(blocks),
        date: activity.date,
        timestamp: parseDate(activity.date),
        image,
        images,
        blocks
      };
    });
  });
}

function getGamePreview(blocks) {
  const text = blocks.flatMap(block => {
    if (block.type === 'text' && typeof block.content === 'string') return [block.content];
    if (block.type === 'list' && Array.isArray(block.content)) return block.content;
    return [];
  }).join(' ').replace(/\s+/g, ' ').trim();
  return truncateText(text, 180);
}

function setImageSource(image, value) {
  image.src = getSafeMediaUrl(value) || 'assets/images/default_cover.png';
  image.addEventListener('error', () => {
    image.src = 'assets/images/default_cover.png';
  }, { once: true });
}

function getSafeMediaUrl(value) {
  if (typeof value !== 'string' || !value) return null;
  try {
    const url = new URL(value, window.location.href);
    if (url.origin === window.location.origin || url.protocol === 'https:') return url.href;
  } catch {
    return null;
  }
  return null;
}

function getSafeLinkUrl(value) {
  if (typeof value !== 'string' || !value) return null;
  try {
    const url = new URL(value, window.location.href);
    if (url.origin === window.location.origin || url.protocol === 'https:' || url.protocol === 'http:') {
      return url.href;
    }
  } catch {
    return null;
  }
  return null;
}

function parseDate(value) {
  if (typeof value === 'number') return value;
  if (typeof value !== 'string') return NaN;

  const dotDate = value.trim().match(/^(\d{1,2})\.(\d{1,2})\.(\d{4})$/);
  if (dotDate) {
    return Date.UTC(Number(dotDate[3]), Number(dotDate[2]) - 1, Number(dotDate[1]));
  }
  return Date.parse(value);
}

function formatDate(timestamp) {
  return new Intl.DateTimeFormat('ru-RU', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC'
  }).format(new Date(timestamp));
}

function truncateText(text, maxLength) {
  const trimmed = text.trim();
  if (trimmed.length <= maxLength) return trimmed;
  return `${trimmed.slice(0, maxLength).replace(/\s+$/, '')}...`;
}
