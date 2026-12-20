<!-- LOVABLE:BEGIN -->
> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history - force pushing, or rebasing/amending/squashing commits
> that are already pushed - as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.
<!-- LOVABLE:END -->

- Funnel state lives only in browser sessionStorage (src/lib/funnel.ts); callbacks post to formsubmit.co, no backend - owner chose not to store leads.
- Scope manufacturer website themes to the model page using data-printer-brand and semantic CSS tokens, so changing a brand never recolours unrelated funnel pages.
- The printer model catalog lives in src/lib/printer-catalog.ts (client-side, curated real models across 10 brands); the model page now has one free-text input with no suggestions, and any non-empty model text must be accepted.
- Full-width header/breadcrumb/footer chrome for /guide/model, /guide/steps, and /guide/callback is shared in src/components/funnel/SupportChrome.tsx; brand-specific footer labels come from the selected brand, while the breadcrumb bar takes its color from BREADCRUMB_COLORS in the catalog module.
- The model route owns a single model value passed to one ModelSearch instance; submission alone navigates to the steps page.
- Shared flow rules and progress timing live in src/lib/support-flow.ts for independent testing; the timed sequence never supplies diagnostic evidence.
- Manufacturer branding is rendered in SupportHeader, never duplicated below the menu, so the active model and steps pages share compact branding.
- Brand selection writes the route issue and selected brand together in its click handler; avoid effect-driven issue writes that can overwrite an immediate selection.
- The site-owned scripted chat lives in src/components/funnel/OwnChat.tsx with route/open helpers in src/lib/own-chat.ts. It is shown only on the model and steps pages; the model page shows its launcher after 5 seconds, a minimized greeting after 15 seconds, and one unanswered-issue reminder after another 10 seconds. The steps page opens it after the countdown. It asks for the issue, printer brand or model, name, and phone number, then sends a contact request through the existing formsubmit.co recipient. Do not commit exported chat transcripts or store visitor contact details in sessionStorage.
