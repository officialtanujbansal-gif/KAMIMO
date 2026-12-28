declare module "mammoth/mammoth.browser.min.js" {
  const mammoth: {
    convertToHtml(input: { arrayBuffer: ArrayBuffer }): Promise<{ value: string }>;
  };
  export default mammoth;
}

declare module "mammoth/mammoth.browser.min.js?url" {
  const mammothUrl: string;
  export default mammothUrl;
}
