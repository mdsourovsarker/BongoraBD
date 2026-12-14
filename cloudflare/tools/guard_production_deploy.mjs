if (process.env.BONGORA_PRODUCTION_DEPLOY !== "YES") {
  console.error("Refusing production deploy: set BONGORA_PRODUCTION_DEPLOY=YES only after readiness approval.");
  process.exit(2);
}

console.log("Production deploy guard passed. This guard does not deploy or change DNS.");
