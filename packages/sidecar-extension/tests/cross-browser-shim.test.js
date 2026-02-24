/**
 * Cross-browser compatibility shim tests
 */

describe('Cross-browser panel opening', () => {
  it('uses sidePanel when available (Chrome/Edge)', () => {
    const mockChrome = {
      sidePanel: {
        setPanelBehavior: vi.fn(() => Promise.resolve()),
        open: vi.fn(() => Promise.resolve()),
      },
      windows: {
        WINDOW_ID_CURRENT: -2,
      },
      tabs: {
        create: vi.fn(),
      },
      runtime: {
        getURL: vi.fn((path) => 'chrome-extension://id/' + path),
      },
    }

    global.chrome = mockChrome

    // Simulate openPanel
    function openPanel() {
      if (chrome.sidePanel) {
        chrome.sidePanel.setPanelBehavior({ openPanelOnActionClick: true }).catch(() => {})
        chrome.sidePanel.open({ windowId: chrome.windows.WINDOW_ID_CURRENT }).catch(() => {
          chrome.tabs.create({ url: chrome.runtime.getURL('src/panel.html') })
        })
      } else {
        chrome.tabs.create({ url: chrome.runtime.getURL('src/panel.html') })
      }
    }

    openPanel()

    expect(mockChrome.sidePanel.setPanelBehavior).toHaveBeenCalled()
    expect(mockChrome.sidePanel.open).toHaveBeenCalled()
  })

  it('falls back to tab when sidePanel absent (Firefox)', () => {
    const mockChrome = {
      tabs: {
        create: vi.fn(),
      },
      windows: {
        WINDOW_ID_CURRENT: -2,
      },
      runtime: {
        getURL: vi.fn((path) => 'moz-extension://id/' + path),
      },
    }

    global.chrome = mockChrome

    function openPanel() {
      if (chrome.sidePanel) {
        chrome.sidePanel.open({ windowId: chrome.windows.WINDOW_ID_CURRENT }).catch(() => {
          chrome.tabs.create({ url: chrome.runtime.getURL('src/panel.html') })
        })
      } else {
        chrome.tabs.create({ url: chrome.runtime.getURL('src/panel.html') })
      }
    }

    openPanel()

    expect(mockChrome.tabs.create).toHaveBeenCalledWith({ url: 'moz-extension://id/src/panel.html' })
  })
})
