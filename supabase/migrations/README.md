# Database migration notes

The connected Supabase project already contains an earlier migration history that is not fully represented in this repository. The SQL files in this directory record the operational fixes added on 2026-12-15; they are not a complete bootstrap history for a brand-new Supabase project.

Do not run these files against a fresh project as if they create the whole VANTORA schema. Before setting up a new environment or using `supabase db push`, restore the missing historical migration files or establish and review a proper baseline from the live project. Keep future schema changes versioned here and verify each applied migration against the connected project.
