import type { Rectangle } from 'electron';

const WIDTH = 204;
const HEIGHT = 68;
const BOTTOM_INSET = 12;

export function overlayFrame(workArea: Rectangle): Rectangle {
  return {
    width: WIDTH,
    height: HEIGHT,
    x: workArea.x + Math.round((workArea.width - WIDTH) / 2),
    y: workArea.y + workArea.height - HEIGHT - BOTTOM_INSET
  };
}
