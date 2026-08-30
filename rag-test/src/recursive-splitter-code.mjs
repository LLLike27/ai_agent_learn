/**
 * 按语言递归切分代码演示
 * 功能：使用 RecursiveCharacterTextSplitter.fromLanguage('js') 按
 * JavaScript 语言的语法分隔符递归切分一段 JS 代码，
 * 并统计每个分块的字符数
 */

// 加载 .env 环境变量（此处演示，实际本文件未用到）
import "dotenv/config";
// 引入 cheerio（本文件未使用，仅作演示导入）
import "cheerio";
// 文档模型：把待切分的代码包装成 Document 对象
import { Document } from "@langchain/core/documents";
// 文本切分器：RecursiveCharacterTextSplitter 通用递归切分器
// LatexTextSplitter 为 LaTeX 专用切分器（本文件仅导入，未使用）
import { LatexTextSplitter, RecursiveCharacterTextSplitter } from "@langchain/textsplitters";

// 一段完整的 JS 示例代码（实现购物车功能），作为待切分的样本
const jsCode = `// Complete shopping cart implementation
class Product {
  constructor(id, name, price, description) {
    this.id = id;
    this.name = name;
    this.price = price;
    this.description = description;
  }

  getFormattedPrice() {
    return '$' + this.price.toFixed(2);
  }
}

class ShoppingCart {
  constructor() {
    this.items = [];
    this.discountCode = null;
    this.taxRate = 0.08;
  }

  addItem(product, quantity = 1) {
    const existingItem = this.items.find(item => item.product.id === product.id);
    if (existingItem) {
      existingItem.quantity += quantity;
    } else {
      this.items.push({ product, quantity, addedAt: new Date() });
    }
    return this;
  }

  removeItem(productId) {
    this.items = this.items.filter(item => item.product.id !== productId);
    return this;
  }

  calculateSubtotal() {
    return this.items.reduce((total, item) => {
      return total + (item.product.price * item.quantity);
    }, 0);
  }

  calculateTotal() {
    const subtotal = this.calculateSubtotal();
    const discount = this.calculateDiscount();
    const tax = (subtotal - discount) * this.taxRate;
    return subtotal - discount + tax;
  }

  calculateDiscount() {
    if (!this.discountCode) return 0;
    const discounts = { 'SAVE10': 0.10, 'SAVE20': 0.20, 'WELCOME': 0.15 };
    return this.calculateSubtotal() * (discounts[this.discountCode] || 0);
  }
}

// Usage example
const product1 = new Product(1, 'Laptop', 999.99, 'High-performance laptop');
const product2 = new Product(2, 'Mouse', 29.99, 'Wireless mouse');
const cart = new ShoppingCart();
cart.addItem(product1, 1).addItem(product2, 2);
console.log('Total:', cart.calculateTotal());`;

// 将 JS 代码包装成 Document 对象
const jsCodeDoc = new Document({
    pageContent: jsCode
});

// 按 JavaScript 语言创建递归切分器：自动使用 JS 语法分隔符（注释、空行、分号等）切分
const codeSplitter = RecursiveCharacterTextSplitter.fromLanguage('js', {
    chunkSize: 300,
    chunkOverlap: 60,
})

// 执行切分：把代码文档切成多个小块
const splitDocuments = await codeSplitter.splitDocuments([jsCodeDoc]);

// console.log(splitDocuments);

// 遍历每个切分后的块，打印内容及其字符数
splitDocuments.forEach(document => {
    console.log(document);
    console.log('charater length:',document.pageContent.length);
});



