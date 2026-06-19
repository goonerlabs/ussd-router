export interface UssdRequest {
  sessionId?: string;
  serviceCode?: string;
  phoneNumber?: string;
  text?: string;
}

export type ScreenName = string;
export type Handler = (ctx: Ctx) => ScreenResult | Promise<ScreenResult>;
export type Next = ScreenName | Handler;

export interface MenuItem {
  label: string;
  next: Next;
}

export interface MenuOpts {
  invalidText?: string;
}

export type ScreenResult =
  | { kind: 'con'; text: string }
  | { kind: 'end'; text: string }
  | { kind: 'prompt'; text: string; next?: Next }
  | { kind: 'menu'; title: string; items: MenuItem[]; opts: MenuOpts };

export declare class Ctx {
  sessionId?: string;
  phoneNumber?: string;
  serviceCode?: string;
  text: string;
  /** The value the user entered to arrive at this screen. */
  input: string;
  /** Every input entered so far, in order. */
  history: string[];
  con(text: string): ScreenResult;
  end(text: string): ScreenResult;
  prompt(text: string, opts?: { next?: Next }): ScreenResult;
  menu(title: string, items: MenuItem[], opts?: MenuOpts): ScreenResult;
}

export interface Router {
  screen(name: ScreenName, handler: Handler): Router;
  handle(req: UssdRequest): Promise<string>;
  readonly start: string;
}

export declare function createRouter(options?: { start?: string }): Router;
export declare function expressHandler(
  router: Router
): (req: { body?: UssdRequest }, res: { set(k: string, v: string): unknown; send(b: string): unknown }) => Promise<void>;
export declare function parseInputs(text?: string | null): string[];
