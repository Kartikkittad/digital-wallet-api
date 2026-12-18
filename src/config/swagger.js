const fs = require('fs');
const path = require('path');
const YAML = require('yaml');
const { port } = require('./env');

const spec = YAML.parse(fs.readFileSync(path.join(__dirname, '../../docs/swagger.yaml'), 'utf8'));

spec.servers = [{ url: `http://localhost:${port}/api/v1`, description: 'Local' }];
if (spec.paths['/health']?.get) {
  spec.paths['/health'].get.servers = [{ url: `http://localhost:${port}` }];
}

module.exports = spec;
