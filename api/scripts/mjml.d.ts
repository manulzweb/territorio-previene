// Minimal typing for the MJML compiler (dev dependency, build-time only).
declare module "mjml" {
  interface MjmlResult {
    html: string;
    errors: Array<{ line: number; message: string; tagName: string }>;
  }
  export default function mjml2html(input: string, options?: Record<string, unknown>): Promise<MjmlResult>;
}
