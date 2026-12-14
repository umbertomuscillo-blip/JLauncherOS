import type { NotchMetrics } from '~types';
import type {
  BentoConfigurableWidget,
  CalendarWidgetSize,
  NotchConfigurableTab,
} from './NotchConfigPanel';

export type NotchVisualState = 'jarvis' | 'alert' | 'media-expanded' | 'media' | 'idle';
export type NotchTab = NotchConfigurableTab | 'settings' | 'led' | 'ross';
export type BentoWidgetId = BentoConfigurableWidget;

export const DEFAULT_NOTCH_TABS: NotchConfigurableTab[] = ['bento', 'media', 'shelf', 'timer', 'teleprompter'];
export const DEFAULT_BENTO_WIDGETS: BentoWidgetId[] = ['timer', 'music', 'ross', 'calendar', 'weather'];

export const BENTO_WIDGET_WIDTHS: Record<BentoWidgetId, number> = {
  timer: 106,
  music: 184,
  ross: 142,
  apps: 112,
  calendar: 74,
  weather: 164,
};

/**
 * Calcola le dimensioni e il raggio di curvatura del Notch in base allo stato interattivo
 * e alle caratteristiche fisiche dello schermo rilevate da Cocoa.
 */
export function computeNotchDimensions(
  visualState: NotchVisualState,
  notchMetrics: NotchMetrics,
  activeTab: NotchTab = 'media',
  bentoWidgets: BentoWidgetId[] = DEFAULT_BENTO_WIDGETS,
  hasActiveTimer = false,
  calendarSize: CalendarWidgetSize = '2x1',
  hasPendingApproval = false,
  hasPetPresence = false,
  alertTextLength = 0,
) {
  const hasNotch = notchMetrics.hasNotch;
  const barHeight =
    notchMetrics.menuBarHeight && notchMetrics.menuBarHeight > 0
      ? notchMetrics.menuBarHeight
      : notchMetrics.notchHeight;

  switch (visualState) {
    case 'jarvis':
      return {
        width: 500,
        height: 160 + (hasNotch ? barHeight * 0.5 : 0),
        borderRadius: 28,
      };
    case 'alert': {
      const isLongAlert = alertTextLength > 95;
      const isMediumAlert = alertTextLength > 48;
      const extraAlertHeight = isLongAlert ? 86 : isMediumAlert ? 64 : 42;
      const baseWidth = hasPendingApproval
        ? Math.max(notchMetrics.notchWidth + 220, 440)
        : isMediumAlert
          ? Math.min(540, Math.max(notchMetrics.notchWidth + 240, 480))
          : Math.max(notchMetrics.notchWidth + 130, 340);
      return {
        width: baseWidth,
        height: hasNotch
          ? Math.max(barHeight, notchMetrics.notchHeight) + extraAlertHeight
          : isLongAlert
            ? 76
            : isMediumAlert
              ? 56
              : 34,
        borderRadius: isMediumAlert ? 22 : 20,
      };
    }
    case 'media-expanded': {
      const notchPad = hasNotch ? Math.max(barHeight, notchMetrics.notchHeight) + 12 : 0;
      if (activeTab === 'bento') {
        const activeCount = Math.max(bentoWidgets.length, 1);
        const cardsWidth = bentoWidgets.reduce((sum, id) => {
          if (id === 'calendar') {
            return sum + (calendarSize === '2x1' ? 156 : 78);
          }
          return sum + BENTO_WIDGET_WIDTHS[id];
        }, 0);
        const gapsWidth = Math.max(0, activeCount - 1) * 8;
        const dynamicWidth = Math.max(460, Math.min(960, cardsWidth + gapsWidth + 44));
        return {
          width: dynamicWidth,
          height: 172 + notchPad,
          borderRadius: 28,
        };
      }
      if (activeTab === 'shelf') {
        return {
          width: 620,
          height: 210 + notchPad,
          borderRadius: 28,
        };
      }
      if (activeTab === 'timer') {
        return {
          width: 620,
          height: 142 + notchPad,
          borderRadius: 28,
        };
      }
      if (activeTab === 'colors') {
        return {
          width: 620,
          height: 132 + notchPad,
          borderRadius: 28,
        };
      }
      if (activeTab === 'teleprompter') {
        return {
          width: 560,
          height: 156 + notchPad,
          borderRadius: 28,
        };
      }
      if (activeTab === 'settings') {
        return {
          width: 680,
          height: 335 + notchPad,
          borderRadius: 28,
        };
      }
      if (activeTab === 'led') {
        return {
          width: 640,
          height: 195 + notchPad,
          borderRadius: 28,
        };
      }
      if (activeTab === 'ross') {
        return {
          width: 640,
          height: (hasPendingApproval ? 256 : 220) + notchPad,
          borderRadius: 28,
        };
      }
      return {
        width: 640,
        height: 168 + notchPad,
        borderRadius: 28,
      };
    }
    case 'media':
      return {
        width: hasNotch ? Math.max(notchMetrics.notchWidth + 230, 430) : 370,
        height: hasNotch ? Math.max(barHeight, notchMetrics.notchHeight) : Math.min(Math.max(barHeight, 30), 34),
        borderRadius: 20,
      };
    case 'idle':
    default:
      if (hasActiveTimer) {
        return {
          width: hasNotch ? Math.max(notchMetrics.notchWidth + 150, 340) : 210,
          height: hasNotch ? Math.max(barHeight, notchMetrics.notchHeight) : Math.min(Math.max(barHeight, 28), 32),
          borderRadius: 20,
        };
      }
      return {
        width: hasPetPresence
          ? hasNotch
            ? Math.max(notchMetrics.notchWidth + 150, 340)
            : 220
          : hasNotch
            ? notchMetrics.notchWidth
            : 172,
        height: hasNotch ? notchMetrics.notchHeight : Math.min(Math.max(barHeight, 26), 30),
        borderRadius: hasNotch ? 16 : 20,
      };
  }
}

/**
 * Determina se un punto (cursore mouse) si trova all'interno della zona cieca del Notch.
 */
export function isPointerInNotchZone(
  pointerX: number,
  pointerY: number,
  screenWidth: number,
  metrics: NotchMetrics,
): boolean {
  const screenCenterX = screenWidth / 2;
  const notchHalfWidth = (metrics.hasNotch ? metrics.notchWidth : 180) / 2 + 16;
  const notchMaxY = metrics.hasNotch ? metrics.notchHeight + 24 : 48;
  return pointerY <= notchMaxY && Math.abs(pointerX - screenCenterX) <= notchHalfWidth;
}
