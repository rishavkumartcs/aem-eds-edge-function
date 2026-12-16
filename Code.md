http://localhost:3000/design-block-master/en/block-library/form-variations/field-types
https://author-p220207-e2271469.adobeaemcloud.com/ui#/@tcsdemopartnersandbox/aem/universal-editor/canvas/author-p220207-e2271469.adobeaemcloud.com/content/tcs-corp/design-block-master/en/block-library/form-variations/field-types.html


$env:Path += ";C:\Users\2994696\AppData\Roaming\npm"

npm install --ignore-scripts

npm install -g @adobe/aio-cli

"aio --version"

"aio plugins:install @adobe/aio-cli-plugin-aem"

"aio aem --help" --> to see AEM-related commands.



aio plugins install @adobe/aio-cli-plugin-aem-edge-functions

aio login
aio aem edge-functions setup

aio aem edge-functions serve


$env:PATH = "$env:APPDATA\fastly;$env:PATH"
$env:FASTLY_VICEROY_USE_PATH = "1"
aio aem edge-functions serve


