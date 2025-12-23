// 存储所有标签页数据
let allTabs = [];
let selectedTabIds = new Set();

// 提取主域名（使用 Mozilla Public Suffix List）
function extractMainDomain(url) {
  try {
    const urlObj = new URL(url);
    const hostname = urlObj.hostname;
    
    // 处理 IP 地址
    if (/^\d{1,3}(\.\d{1,3}){3}$/.test(hostname)) {
      return hostname;
    }
    
    // 处理 localhost
    if (hostname === 'localhost') {
      return 'localhost';
    }
    
    // 分割域名
    const parts = hostname.split('.');
    
    // 检查是否匹配公共后缀列表中的任何后缀
    // 从最长可能的匹配开始检查
    for (let i = 2; i <= parts.length; i++) {
      const suffix = parts.slice(-i).join('.');
      if (PUBLIC_SUFFIX_LIST.includes(suffix)) {
        // 找到匹配的后缀，返回主域名
        if (parts.length > i) {
          return parts.slice(-(i + 1)).join('.');
        } else {
          // 如果整个域名都是公共后缀，返回完整域名
          return hostname;
        }
      }
    }
    
    // 如果没有找到匹配的公共后缀，使用默认规则
    if (parts.length >= 2) {
      return parts.slice(-2).join('.');
    }
    
    return hostname;
  } catch (e) {
    return null;
  }
}

// 按域名分组标签页
function groupTabsByDomain(tabs) {
  const groups = {};
  
  tabs.forEach(tab => {
    const domain = extractMainDomain(tab.url);
    if (domain) {
      if (!groups[domain]) {
        groups[domain] = [];
      }
      groups[domain].push(tab);
    }
  });
  
  // 按标签数量降序排序
  const sortedGroups = Object.entries(groups)
    .sort((a, b) => b[1].length - a[1].length);
  
  return sortedGroups;
}

// 更新选中数量显示
function updateSelectedCount() {
  document.getElementById('selectedCount').textContent = selectedTabIds.size;
  document.getElementById('closeSelected').disabled = selectedTabIds.size === 0;
}

// 更新域名复选框状态（全选/部分选中/未选中）
function updateDomainCheckbox(domain) {
  const domainCheckbox = document.querySelector(`.domain-checkbox[data-domain="${domain}"]`);
  if (!domainCheckbox) return;
  
  const tabCheckboxes = document.querySelectorAll(`.tab-checkbox[data-domain="${domain}"]`);
  const checkedCount = Array.from(tabCheckboxes).filter(cb => cb.checked).length;
  
  if (checkedCount === 0) {
    domainCheckbox.checked = false;
    domainCheckbox.indeterminate = false;
  } else if (checkedCount === tabCheckboxes.length) {
    domainCheckbox.checked = true;
    domainCheckbox.indeterminate = false;
  } else {
    domainCheckbox.checked = false;
    domainCheckbox.indeterminate = true;
  }
}

// 渲染域名列表
function renderDomainList(groups) {
  const container = document.getElementById('domainList');
  const emptyState = document.getElementById('emptyState');
  
  if (groups.length === 0) {
    container.style.display = 'none';
    emptyState.style.display = 'block';
    return;
  }
  
  container.style.display = 'block';
  emptyState.style.display = 'none';
  container.innerHTML = '';
  
  groups.forEach(([domain, tabs], index) => {
    const group = document.createElement('div');
    group.className = 'domain-group';
    group.style.animationDelay = `${index * 0.05}s`;
    
    // 域名头部
    const header = document.createElement('div');
    header.className = 'domain-header';
    header.innerHTML = `
      <input type="checkbox" class="domain-checkbox" data-domain="${domain}">
      <span class="domain-name">${domain}</span>
      <span class="domain-count">${tabs.length}</span>
      <span class="expand-icon">▼</span>
    `;
    
    // 标签页列表
    const tabList = document.createElement('div');
    tabList.className = 'tab-list';
    
    tabs.forEach(tab => {
      const tabItem = document.createElement('div');
      tabItem.className = 'tab-item';
      
      const favicon = tab.favIconUrl || 'data:image/svg+xml,<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16"><rect fill="%23ddd" width="16" height="16" rx="2"/></svg>';
      
      tabItem.innerHTML = `
        <input type="checkbox" class="tab-checkbox" data-tab-id="${tab.id}" data-domain="${domain}">
        <img class="tab-favicon" src="${favicon}" onerror="this.src='data:image/svg+xml,<svg xmlns=%22http://www.w3.org/2000/svg%22 viewBox=%220 0 16 16%22><rect fill=%22%23ddd%22 width=%2216%22 height=%2216%22 rx=%222%22/></svg>'">
        <span class="tab-title" title="${tab.title}">${tab.title || '无标题'}</span>
      `;
      
      tabList.appendChild(tabItem);
    });
    
    group.appendChild(header);
    group.appendChild(tabList);
    container.appendChild(group);
    
    // 域名复选框事件
    const domainCheckbox = header.querySelector('.domain-checkbox');
    domainCheckbox.addEventListener('click', (e) => {
      e.stopPropagation();
      const isChecked = domainCheckbox.checked;
      const tabCheckboxes = tabList.querySelectorAll('.tab-checkbox');
      
      tabCheckboxes.forEach(cb => {
        cb.checked = isChecked;
        const tabId = parseInt(cb.dataset.tabId);
        if (isChecked) {
          selectedTabIds.add(tabId);
        } else {
          selectedTabIds.delete(tabId);
        }
      });
      
      domainCheckbox.indeterminate = false;
      updateSelectedCount();
    });
    
    // 点击头部展开/收起
    header.addEventListener('click', (e) => {
      if (e.target.classList.contains('domain-checkbox')) return;
      group.classList.toggle('expanded');
    });
    
    // 单个标签页复选框事件
    tabList.querySelectorAll('.tab-checkbox').forEach(cb => {
      cb.addEventListener('change', () => {
        const tabId = parseInt(cb.dataset.tabId);
        if (cb.checked) {
          selectedTabIds.add(tabId);
        } else {
          selectedTabIds.delete(tabId);
        }
        updateDomainCheckbox(domain);
        updateSelectedCount();
      });
    });
  });
}

// 更新统计信息
function updateStats(tabs, groups) {
  document.getElementById('totalTabs').textContent = tabs.length;
  document.getElementById('totalDomains').textContent = groups.length;
}

// 初始化
async function init() {
  try {
    // 获取所有标签页
    allTabs = await chrome.tabs.query({});
    
    // 过滤掉无效的URL（chrome://、edge://等）
    const validTabs = allTabs.filter(tab => {
      return tab.url && 
             !tab.url.startsWith('chrome://') && 
             !tab.url.startsWith('chrome-extension://') &&
             !tab.url.startsWith('edge://') &&
             !tab.url.startsWith('about:') &&
             !tab.url.startsWith('file://');
    });
    
    const groups = groupTabsByDomain(validTabs);
    
    updateStats(validTabs, groups);
    renderDomainList(groups);
    updateSelectedCount();
  } catch (error) {
    console.error('初始化失败:', error);
  }
}

// 全选
document.getElementById('selectAll').addEventListener('click', () => {
  document.querySelectorAll('.tab-checkbox').forEach(cb => {
    cb.checked = true;
    selectedTabIds.add(parseInt(cb.dataset.tabId));
  });
  
  document.querySelectorAll('.domain-checkbox').forEach(cb => {
    cb.checked = true;
    cb.indeterminate = false;
  });
  
  updateSelectedCount();
});

// 取消全选
document.getElementById('deselectAll').addEventListener('click', () => {
  document.querySelectorAll('.tab-checkbox').forEach(cb => {
    cb.checked = false;
  });
  
  document.querySelectorAll('.domain-checkbox').forEach(cb => {
    cb.checked = false;
    cb.indeterminate = false;
  });
  
  selectedTabIds.clear();
  updateSelectedCount();
});

// 关闭选中的标签页
document.getElementById('closeSelected').addEventListener('click', async () => {
  if (selectedTabIds.size === 0) return;
  
  const tabIdsToClose = Array.from(selectedTabIds);
  
  try {
    await chrome.tabs.remove(tabIdsToClose);
    selectedTabIds.clear();
    // 重新加载列表
    init();
  } catch (error) {
    console.error('关闭标签页失败:', error);
  }
});

// 页面加载时初始化
document.addEventListener('DOMContentLoaded', init);
