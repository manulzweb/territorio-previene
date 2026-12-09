/** CLI: `npm run templates:build` regenerates src/messaging/templates/email.generated.ts from the MJML layout. */
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { compileEmailTemplates, generatedSource } from "./email-templates.lib.js";

const target = join(process.cwd(), "src/messaging/templates/email.generated.ts");
compileEmailTemplates()
  .then((templates) => {
    writeFileSync(target, generatedSource(templates));
    console.log("Email templates written to", target);
  })
  .catch((error) => {
    console.error(error);
    process.exit(1);
  });
