import type { TextElement } from "@busy-app/busy-lib";
import type { Page } from "./pages.ts";
import { ascii } from "./text.ts";

export type Frame = TextElement[];

// The screen is 72×16: two rows of the small font, as on a platform departure board.
const ROW_Y = [0, 8];
const NUM_X = 2;
const DEST_X = 9;
const TIME_X = 55;
const NUM_WIDTH = 5;
const DEST_WIDTH = 42;
const TIME_WIDTH = 15;

/** Pixels per minute. */
const ROW_SCROLL_RATE = 750;

export function dim(color: string): string {
  return `${color.slice(0, 7)}80`;
}

/** A row of text that scrolls slowly when it does not fit. */
function line(id: string, y: number, text: string, color: string): TextElement {
  return {
    id,
    type: "text",
    x: 2,
    y,
    width: 68,
    text: ascii(text),
    font: "small",
    color,
    scroll_rate: ROW_SCROLL_RATE,
    scroll_start_delay: 500,
  };
}

/** Two arrivals: "1. Upminster  3 m". */
export function tickerFrame(page: Page, color: string): Frame {
  const frame: Frame = [];
  page.slice(0, ROW_Y.length).forEach((entry, row) => {
    if (!entry) return;
    const [number, arrival] = entry;
    const y = ROW_Y[row];
    const label = arrival.minutes === 0 ? "due" : `${arrival.minutes} m`;
    frame.push(
      { id: `row${row}_num`, type: "text", x: NUM_X, y, width: NUM_WIDTH, text: `${number}.`, font: "small", color },
      {
        id: `row${row}_dest`,
        type: "text",
        x: DEST_X,
        y,
        width: DEST_WIDTH,
        text: ascii(arrival.destination),
        font: "small",
        color,
        scroll_rate: ROW_SCROLL_RATE,
        scroll_start_delay: 100,
      },
      { id: `row${row}_time`, type: "text", x: TIME_X, y, width: TIME_WIDTH, text: label, font: "small", color },
    );
  });
  return frame;
}

/** Where the ticker is (top) and what is happening there (bottom): loading, no trains, an error or a hint. */
export function statusFrame(title: string, status: string, color: string): Frame {
  return [line("status_title", ROW_Y[0], title, dim(color)), line("status_text", ROW_Y[1], status, color)];
}

/** A short confirmation such as "Saved", centred. */
export function noticeFrame(text: string, color: string): Frame {
  return [{ id: "notice", type: "text", x: 36, y: 8, align: "center", text: ascii(text), font: "small", color }];
}

/** Menu: breadcrumb and position on the top row, the selected entry below it. */
export function menuFrame(title: string, label: string, index: number, count: number, color: string): Frame {
  const pos = count > 1 ? `${index + 1}/${count}` : "";
  return [
    {
      id: "menu_title",
      type: "text",
      x: 0,
      y: ROW_Y[0],
      width: pos ? 72 - 4 * pos.length - 2 : 72,
      text: ascii(title),
      font: "small",
      color: dim(color),
    },
    { id: "menu_pos", type: "text", x: 72, y: ROW_Y[0], align: "top_right", text: pos, font: "small", color: dim(color) },
    line("menu_item", ROW_Y[1], label, color),
  ];
}
