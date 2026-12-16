/*
Copyright 2025 Adobe. All rights reserved.
This file is licensed to you under the Apache License, Version 2.0 (the "License");
you may not use this file except in compliance with the License. You may obtain a copy
of the License at http://www.apache.org/licenses/LICENSE-2.0

Unless required by applicable law or agreed to in writing, software distributed under
the License is distributed on an "AS IS" BASIS, WITHOUT WARRANTIES OR REPRESENTATIONS
OF ANY KIND, either express or implied. See the License for the specific language
governing permissions and limitations under the License.
*/

/// <reference types="@fastly/js-compute" />

import * as response from './lib/response.js';
import { log } from './lib/log.js';
import { ConfigStore } from 'fastly:config-store';
import { KVStore } from 'fastly:kv-store';
import { SecretStoreManager } from './lib/config.js';
import { handleForm, handleSubmissions, getCorsHeaders } from './server.js';
import { weatherHandler } from "./weather.js";

addEventListener("fetch", (event) => event.respondWith(handleRequest(event)));

async function handleRequest(event) {
  const req = event.request;
  const url = new URL(req.url);

  let finalResponse;

  const isFormApi =
    url.pathname === '/api/form' ||
    url.pathname === '/api/submissions';

  try {
    // Handle CORS preflight
    if (isFormApi && req.method === 'OPTIONS') {
      finalResponse = new Response(null, {
        status: 204,
        headers: getCorsHeaders(req),
      });
    }

    // Existing routes
    else if (url.pathname === '/' && req.method === 'GET') {
      finalResponse = new Response(
        'Hello World from the edge!',
        { status: 200 }
      );
    }

    else if (
      url.pathname === '/hello-world' &&
      req.method === 'GET'
    ) {
      finalResponse = new Response(
        'Hello World from the edge!',
        { status: 200 }
      );
    }

    else if (
      url.pathname === '/weather' &&
      req.method === 'GET'
    ) {
      finalResponse = await weatherHandler(req, event.client);
    }

    else if (
      url.pathname === '/api/form' &&
      req.method === 'POST'
    ) {
          finalResponse = await handleForm(
        req,
        new KVStore('kv_default')
      );
    }

    else if (
      url.pathname === '/api/submissions' &&
      req.method === 'GET'
    ) {
      finalResponse = await handleSubmissions(
        req,
        new KVStore('kv_default'),
        () => SecretStoreManager.getSecret('FORM_READ_TOKEN')
      );
    }

    else {
      finalResponse = response.notFound();
    }

  } catch (err) {
    console.error(err);

    finalResponse = response.error();
  }

  // Ensure CORS headers are present even on unexpected errors
  if (isFormApi) {
    const corsHeaders = getCorsHeaders(req);

    Object.entries(corsHeaders).forEach(([key, value]) => {
      finalResponse.headers.set(key, value);
    });
  }

  log(req, finalResponse);

  return finalResponse;
}
