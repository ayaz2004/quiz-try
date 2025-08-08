const puppeteer = require('puppeteer');

class ScraperService{
    constructor(){
        this.browserConfig = {
            headless: 'new', 
            args: [
                '--no-sandbox',
                '--disable-setuid-sandbox',
                '--disable-images',
                '--disable-javascript',
                '--disable-plugins',
                '--disable-extensions',
                '--no-first-run',
                '--disable-default-apps'
            ]
        };
    }

    validateUrl(url) {
        try {
            const urlObj = new URL(url);
            const allowedProtocols = ['http:', 'https:'];
            
            if (!allowedProtocols.includes(urlObj.protocol)) {
                return { 
                    isValid: false, 
                    error: 'Invalid protocol. Only HTTP and HTTPS are allowed.' 
                };
            }

            const blockedDomains = ['localhost', '127.0.0.1', '0.0.0.0', '::1'];
            if (blockedDomains.some(domain => urlObj.hostname.includes(domain))) {
                return { 
                    isValid: false, 
                    error: 'Access to local addresses is not allowed.' 
                };
            }

            return { isValid: true };
        } catch (error) {
            return { 
                isValid: false, 
                error: 'Invalid URL format.' 
            };
        }
    }

    async scrapeContent(url) {
        const validation = this.validateUrl(url);
        if (!validation.isValid) {
            throw new Error(validation.error);
        }

        const articleData = await this.scrapeArticle(url);
        return articleData.content;
    }

    async scrapeArticle(url){
        console.log(`Starting to scrape: ${url}`);
        let browser;

        try{
            new URL(url);

            browser = await puppeteer.launch(this.browserConfig);
            const page = await browser.newPage();

            await page.setRequestInterception(true);
            page.on('request', (req) => {
                const resourceType = req.resourceType();
                const blockedTypes = ['image', 'stylesheet', 'font', 'media'];

                if(blockedTypes.includes(resourceType)){
                    req.abort();
                } else {
                    req.continue();
                }
            });

            await page.setUserAgent('Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/91.0.4472.124 Safari/537.36');
            await page.setViewport({width: 1366, height: 768});

            await page.goto(url, {
                waitUntil: 'domcontentloaded',
                timeout: 30000
            });

            await new Promise(resolve => setTimeout(resolve, 2000));

            const articleData = await page.evaluate(() => {
                const titleSelectors = [
                    'h1[data-testid="headline"]',
                    'h1.headline',
                    'h1.entry-title',
                    'h1.post-title',
                    '.article-title h1', 
                    '.post-header h1',
                    'header h1',
                    'h1.title',
                    'h1'
                ];

                const contentSelectors = [
                    '[data-testid="article-body"]',
                    'article .article-content',
                    'article .post-content',
                    '.entry-content',
                    '.post-content',
                    '.article-body',
                    'article',
                    '.content-body',
                    'main .content'
                ];

                const metaSelectors = [
                    'meta[name="description"]',
                    'meta[property="og:description"]',
                    'meta[name="twitter:description"]'
                ];
                
                let title = '';
                for(const selector of titleSelectors){
                   const element = document.querySelector(selector);
                   if(element && element.textContent.trim().length > 10){
                    title = element.textContent.trim();
                    break;
                   }
                }

                let content = '';
                for(const selector of contentSelectors) {
                    const element = document.querySelector(selector);
                    if(element){
                        const clonedElement = element.cloneNode(true);

                        const unwantedSelectors = [
                            'script', 'style', 'nav', 'header', 'footer', 'aside', '.advertisement', '.ads', '.social-share', '.related-articles', '.comments', '.newsletter-signup', '.popup', '.modal', '[data-ad]', '[class*="ad-"]'
                        ];

                        unwantedSelectors.forEach(sel => {
                            const unwanted = clonedElement.querySelectorAll(sel);
                            unwanted.forEach(el => el.remove());
                        });

                        content = clonedElement.textContent.trim();
                        if (content.length > 300) break;
                    }
                }

                if(!content || content.length < 200) {
                    let metaDescription = '';
                    for(const selector of metaSelectors){
                        const meta = document.querySelector(selector);
                        if (meta && meta.content){
                            metaDescription = meta.content;
                            break;
                        }
                    }

                    const bodyText = document.body.textContent.trim();
                    content = metaDescription ? `${metaDescription}, ${bodyText}` : bodyText;
                }

                content = content.replace(/\s+/g, ' ').replace(/\n+/g, ' ').trim();
                
                return {
                    title: title || document.title || 'Untitled Article',
                    content: content,
                    url: window.location.href,
                    domain: window.location.hostname
                };
            });

            if(!articleData.content || articleData.content.length < 100) {
                throw new Error('Insufficient content extracted. The article might be behind a paywall or have restricted access.');
            }

            const processedData = this.processArticleContent(articleData);

            console.log(`Successfully acraped article: ${processedData.wordCount} words`);
            return processedData;
        } catch (error) {
            console.error('Error in scraping the url and error is: ', error.message);

            if(error.message.includes('net::ERR_NAME_NOT_RESOLVED')) {
                throw new Error('Unable ot reach the website. Please check your url.');
            } else if(error.message.includes('net::ERR_INTERNET_DISCONNNECTED')) {
                throw new Error('No internet connection. Please check your network.')
            } else if(error.message.includes('TimeoutError')) {
                throw new Error('The website tooke too long time to load. Please try again.');
            } else {
                throw new Error(`Scraping failed: $error.message`);
            } 
        } finally {
            if (browser) {
                await browser.close();
            }
        }
       }

       processArticleContent(articleData){
            const { title, content, url, domain } = articleData;

             let processedContent = content.replace(/\s+/g, ' ').replace(/[^\w\s.,!?;:()\-"']/g, '').trim();

            const maxLength = 4000;
            if(processedContent.length > maxLength) {
               const firstPart = processedContent.substring(0, maxLength*0.7);
               const lastPart = processedContent.substring(processedContent.length-maxLength*0.3);
               processedContent = `${firstPart}... ${lastPart}`;
            }

            const words = processedContent.split(' ').filter(word => word.length > 0);

            return {
                title: title.substring(0, 200),
                content: processedContent,
                url, 
                domain,
                wordCount: words.length,
                characterCount: processedContent.length,
                estimatedReadingTime: Math.ceil(words.length/200),
                scrapedAt: new Date().toISOString()
            };
       }

       async validateURL(url) {
           try {
             const urlObj = new URL(url);

             const allowedProtocols = ['http:', 'https:'];
             if(!allowedProtocols.includes(urlObj.protocol)) {
                throw new Error('Only HTTP and HTTPS URLs are allowed');
             }

             const blockedHosts = ['localhost', '127.0.0.1', '0.0.0.0', '::1'];
             if(blockedHosts.includes(urlObj.hostname)) {
                throw new Error('Local URLs are not allowed');
             }
             return true;
           } catch (error) {
               throw new Error(`Invalid URL: ${error.message}`);
           }
        }
    }

module.exports = new ScraperService();