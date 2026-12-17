# Migração do rastreamento para GTM

Hoje `src/components/analytics/Analytics.astro` carrega `gtag.js` diretamente e expõe `window.lojivaTrack` para os componentes do site. `SignupForm.tsx` emite `trial_started` somente quando `POST /register` devolve `analytics.trial_started`; o backend é a fonte do evento e do `event_id`.

Quando o GTM for instalado:

1. Crie no GTM um evento personalizado `trial_started` e mapeie apenas `event_id`, `trial_id_hash`, `account_id_hash`, `plan_id`, `trial_days`, `signup_method` e `source_surface` para a tag GA4. Não envie nome, e-mail, telefone, documento, UTMs nem os objetos de atribuição nesse evento.
2. Substitua a chamada `window.gtag('event', 'trial_started', ...)` por `window.dataLayer.push({ event: 'trial_started', ...payload })`, mantendo a guarda `lj_trial_started_<event_id>` e o limite de 1500 ms para redirecionar. Configure no GTM a tag e o gatilho desse evento antes de remover a chamada direta.
3. Migre os demais métodos de `window.lojivaTrack` individualmente para `dataLayer.push({ event: '...', ... })`. Preserve `trackMeta('Lead', ...)` e `signupStart` enquanto os eventos Meta forem enviados diretamente por este arquivo.
4. Remova o carregamento direto de `gtag.js` e sua configuração somente após validar no GA4 DebugView que há um único `trial_started` por `event_id`. Para teste local, abra `/cadastro?debug_mode=1` e confirme o parâmetro `debug_mode` na configuração da tag GA4 do GTM.

`lj_first_touch` e `lj_last_touch` servem ao `POST /register`; não devem ser copiados para o evento do GA4. O parâmetro de debug atual é ativado somente quando a URL contém `debug_mode=1`.
