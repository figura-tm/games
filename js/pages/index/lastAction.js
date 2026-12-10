export function loadLastAction() {
  fetch('json/games.json')
    .then(response => response.json())
    .then(data => {
      const latest = findLatestUpdate(data.projects || {});
      if (!latest) {
        console.warn('Последнее обновление не найдено в games.json');
        return;
      }

      const container = document.getElementById('last-action-container');
      if (!container) return;
      container.innerHTML = createLastActionHTML(latest);
      
      
      const coverPath = getActionCoverPath(latest.gameId, latest.update);
      applyAverageColorToAction(latest.gameId, coverPath);
    })
    .catch(error => console.error('Ошибка загрузки последнего обновления:', error));
}

function findLatestUpdate(projects) {
  let latest = null;

  Object.entries(projects).forEach(([gameId, game]) => {
    if (!Array.isArray(game.activities)) return;
    if (!game.visible) return;

    game.activities.forEach(update => {
      const updateDate = parseUpdateDate(update.date);
      if (isNaN(updateDate)) return;

      if (!latest || updateDate > latest.date) {
        latest = {
          gameId,
          gameName: game.name || '',
          update,
          date: updateDate,
        };
      }
    });
  });

  return latest;
}

function parseUpdateDate(dateValue) {
  if (typeof dateValue !== 'string') return NaN;
  const normalized = dateValue.trim();

  const isoMatch = normalized.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (isoMatch) {
    return Date.UTC(Number(isoMatch[1]), Number(isoMatch[2]) - 1, Number(isoMatch[3]));
  }

  const dotMatch = normalized.match(/^(\d{1,2})\.(\d{1,2})\.(\d{4})/);
  if (dotMatch) {
    return Date.UTC(Number(dotMatch[3]), Number(dotMatch[2]) - 1, Number(dotMatch[1]));
  }

  return NaN;
}

function getActionCoverPath(gameId, update) {
  if (update.cover) {
    return `assets/pages/games/${gameId}/imgs/${update.cover}`;
  }

  const imgsBlock = Array.isArray(update.blocks)
    ? update.blocks.find(block => block.type === 'imgs' && Array.isArray(block.content) && block.content.length > 0)
    : null;

  if (imgsBlock) {
    return `assets/pages/games/${gameId}/imgs/screens/${imgsBlock.content[0]}`;
  }

  return 'assets/images/default_cover.png';
}

function getActionPreview(update) {
  if (!Array.isArray(update.blocks)) return '';

  const textBlock = update.blocks.find(block => block.type === 'text' && block.content);
  if (textBlock && typeof textBlock.content === 'string') {
    return truncateText(textBlock.content, 180);
  }

  const titleBlock = update.blocks.find(block => block.type === 'title' && block.content);
  if (titleBlock && typeof titleBlock.content === 'string') {
    return titleBlock.content;
  }

  const listBlock = update.blocks.find(block => block.type === 'list' && Array.isArray(block.content) && block.content.length > 0);
  if (listBlock) {
    return listBlock.content.slice(0, 2).join(', ');
  }

  return update.title || '';
}

function truncateText(text, maxLength) {
  const trimmed = text.trim();
  if (trimmed.length <= maxLength) return trimmed;
  return `${trimmed.slice(0, maxLength).replace(/\s+$/, '')}...`;
}

function createLastActionHTML(latest) {
  const coverPath = getActionCoverPath(latest.gameId, latest.update);
  const preview = getActionPreview(latest.update) || 'Описание обновления пока недоступно.';

  return `
    <a href="game-single.html?id=${latest.gameId}" class="last-action-link">
      <div class="last-action-wrapper" id="action-card-${latest.gameId}">
        <div class="action-badge">последнее</div>
        <div class="action-cover">
          <img src="${coverPath}" alt="${latest.update.title}" id="action-cover-${latest.gameId}">
        </div>
        <div class="action-info">
          <div class="action-meta">
            <span class="action-game-name">${latest.gameName}</span>
          </div>
          <h3 class="action-title">${latest.update.title}</h3>
          <div class="action-date">${latest.update.date}</div>
          <p class="action-text">${preview}</p>
          <div class="action-actions">
            <span class="btn action-button">
              <span>К игре</span>
              <i class="fas fa-arrow-right"></i>
            </span>
          </div>
        </div>
      </div>
    </a>
  `;
}

function applyAverageColorToAction(gameId, coverPath) {
  
  const img = new Image();
  img.crossOrigin = 'Anonymous'; 
  img.src = coverPath;

  img.onload = function() {
    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d');
    
    
    
    const scaleSize = 50; 
    canvas.width = scaleSize;
    canvas.height = scaleSize;
    
    ctx.drawImage(img, 0, 0, scaleSize, scaleSize);
    
    
    const imageData = ctx.getImageData(0, 0, scaleSize, scaleSize);
    const data = imageData.data;
    
    let r = 0, g = 0, b = 0;
    let count = 0;
    
    
    for (let i = 0; i < data.length; i += 4) {
      
      if (data[i + 3] < 128) continue; 

      r += data[i];
      g += data[i + 1];
      b += data[i + 2];
      count++;
    }
    
    
    if (count > 0) {
      r = Math.floor(r / count);
      g = Math.floor(g / count);
      b = Math.floor(b / count);
    }

    
    
    const overlayR = 15;
    const overlayG = 15;
    const overlayB = 15;
    const alpha = 0.95;

    
    const finalR = Math.round(r * (1 - alpha) + overlayR * alpha);
    const finalG = Math.round(g * (1 - alpha) + overlayG * alpha);
    const finalB = Math.round(b * (1 - alpha) + overlayB * alpha);
    
    
    
    const card = document.getElementById(`action-card-${gameId}`);
    if (card) {
      
      card.style.backgroundColor = `rgb(${finalR}, ${finalG}, ${finalB})`;
      
      
      const actionInfo = card.querySelector('.action-info');
      if (actionInfo) {
        
        
        const brightness = (finalR * 299 + finalG * 587 + finalB * 114) / 1000;
        
        if (brightness > 128) {
          
          actionInfo.style.color = '#1a1a1a'; 
          actionInfo.style.textShadow = 'none';
        } else {
          
          actionInfo.style.color = '#ffffff';
          
          actionInfo.style.textShadow = '0 1px 2px rgba(0,0,0,0.5)';
        }
      }
    }
  };
  
  img.onerror = function() {
    console.warn(`Could not load image: ${coverPath}`);
    
    const card = document.getElementById(`action-card-${gameId}`);
    if (card) {
       
       card.style.backgroundColor = 'rgba(15, 15, 15, 0.95)';
    }
  };
}