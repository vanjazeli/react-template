import { featureBarrels } from './rules/featureBarrels.js'
import { featureBoundaries } from './rules/featureBoundaries.js'
import { featurePlacement } from './rules/featurePlacement.js'
import { featuresBarrelFileEnforcement } from './rules/featuresBarrelFileEnforcement.js'
import { featureStructure } from './rules/featureStructure.js'

export const customRules = {
  rules: {
    'feature-barrels': featureBarrels,
    'feature-boundaries': featureBoundaries,
    'feature-placement': featurePlacement,
    'feature-structure': featureStructure,
    'features-barrel-file-enforcement': featuresBarrelFileEnforcement,
  },
}
